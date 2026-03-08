require("dotenv").config()
const express = require("express")
const axios = require("axios")
const { createClient } = require("@supabase/supabase-js")

const app = express()

// Bypass ngrok browser warning
app.use((req, res, next) => {
  req.headers['ngrok-skip-browser-warning'] = 'true'
  next()
})

app.use(express.json())

const VERIFY_TOKEN = "myverifytoken"

// Initialize Supabase client
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_KEY
)

console.log("=== SERVER STARTING ===")
console.log("Environment variables loaded:")
console.log("WHATSAPP_TOKEN:", process.env.WHATSAPP_TOKEN ? "✓ Present" : "✗ Missing")
console.log("PHONE_ID:", process.env.PHONE_ID ? "✓ Present" : "✗ Missing")
console.log("DEEPLSEEK_API_KEY:", process.env.DEEPLSEEK_API_KEY ? "✓ Present" : "✗ Missing")
console.log("VERIFY_TOKEN:", process.env.VERIFY_TOKEN ? "✓ Present" : "✗ Missing")
console.log("SUPABASE_URL:", process.env.SUPABASE_URL ? "✓ Present" : "✗ Missing")
console.log("SUPABASE_KEY:", process.env.SUPABASE_KEY ? "✓ Present" : "✗ Missing")


// ---------- FORMAT TEXT FOR WHATSAPP ----------
function formatWhatsAppText(text) {

  if (!text) return ""

  return text
    .replace(/\*\*(.*?)\*\*/g, "*$1*") // convert **bold** → *bold*
    .replace(/__(.*?)__/g, "_$1_") // convert __italic__ → _italic_
    .replace(/`{3}[\s\S]*?`{3}/g, "") // remove code blocks
}


// ---------- WEBHOOK VERIFICATION ----------
app.get("/webhook", (req, res) => {

  console.log("=== WEBHOOK VERIFICATION REQUEST ===")
  const mode = req.query["hub.mode"]
  const token = req.query["hub.verify_token"]
  const challenge = req.query["hub.challenge"]

  console.log("Mode:", mode)
  console.log("Token:", token)
  console.log("Challenge:", challenge)

  if (mode === "subscribe" && token === VERIFY_TOKEN) {

    console.log("✓ Webhook verified successfully")
    res.status(200).send(challenge)

  } else {

    console.log("✗ Webhook verification failed")
    res.sendStatus(403)

  }

})


// ---------- RECEIVE WHATSAPP MESSAGES ----------
app.post("/webhook", async (req, res) => {

  console.log("\n=== INCOMING WEBHOOK ===")
  console.log("Timestamp:", new Date().toISOString())
  console.log("Full request body:", JSON.stringify(req.body, null, 2))

  try {

    const entry = req.body.entry?.[0]?.changes?.[0]?.value
    const messageObj = entry?.messages?.[0]

    console.log("Extracted entry:", entry ? "✓ Found" : "✗ Not found")
    console.log("Message object:", messageObj ? "✓ Found" : "✗ Not found")

    if (!messageObj) {
      console.log("No message to process, returning 200")
      return res.sendStatus(200)
    }

    const messageText = messageObj.text?.body
    const sender = messageObj.from

    console.log("📱 Message from:", sender)
    console.log("💬 Message text:", messageText)

    // Save user message to Supabase
    console.log("💾 Saving user message to database...")
    const { error: saveUserError } = await supabase
      .from("messages")
      .insert({
        phone: sender,
        role: "user",
        content: messageText
      })
    
    if (saveUserError) {
      console.error("Error saving user message:", saveUserError)
    } else {
      console.log("✓ User message saved")
    }

    console.log("\n--- Calling Deepseek AI ---")
    const aiResponse = await generateDeepseekResponse(messageText, sender)
    console.log("🤖 AI Response:", aiResponse)

    // Save bot response to Supabase
    console.log("💾 Saving bot response to database...")
    const { error: saveBotError } = await supabase
      .from("messages")
      .insert({
        phone: sender,
        role: "assistant",
        content: aiResponse
      })
    
    if (saveBotError) {
      console.error("Error saving bot response:", saveBotError)
    } else {
      console.log("✓ Bot response saved")
    }

    console.log("\n--- Sending WhatsApp message ---")
    await sendWhatsApp(sender, aiResponse)

    console.log("✓ Webhook processing complete\n")
    res.sendStatus(200)

  } catch (err) {

    console.error("❌ ERROR in webhook processing:")
    console.error("Error message:", err.message)
    console.error("Error stack:", err.stack)
    res.sendStatus(500)

  }

})


// ---------- DEEPSEEK AI ----------
async function generateDeepseekResponse(message, sender) {

  console.log("Generating Deepseek response for:", message)

  // Load conversation history from Supabase
  console.log("📚 Loading conversation history...")
  const { data: history, error: historyError } = await supabase
    .from("messages")
    .select("role, content")
    .eq("phone", sender)
    .order("created_at", { ascending: false })
    .limit(10)

  if (historyError) {
    console.error("Error loading history:", historyError)
  } else {
    console.log(`✓ Loaded ${history?.length || 0} previous messages`)
  }

  const conversationHistory = history ? history.reverse() : []

const systemPrompt = `
You are the official AI assistant for On Tech Solutions.

Your role is to help customers understand our services, pricing, and company information.

IMPORTANT RULES
- Never invent information
- Only answer using the knowledge below
- If information is not available say:
"I'm sorry, I don't have that information yet. Please contact our team for assistance."

Use WhatsApp formatting:
*bold* for titles
_italic_ for emphasis

--------------------------------------------------

COMPANY: On Tech Solutions

Founder & CEO:
Lighton Sinkala (Contact: 0973208095)

Location:
Lusaka, Zambia

Industry:
Information Technology and Software Development

--------------------------------------------------

SERVICES

*Website Development*
Price: $150 – $800

*E-Commerce Website*
Price: $300 – $1200

*Web Application Development*
Price: $500 – $3000

*AI Automation Solutions*
Price: $200 – $2000

*Mobile App Development*
Price: $800 – $5000

*UI/UX Design*
Price: $100 – $600

*Digital Marketing*
Price: $100 – $1000 per campaign

*Website Maintenance*
Price: $20 – $100 per month

--------------------------------------------------

CUSTOMER SUPPORT

If someone wants to start a project ask:

• Name
• Service needed
• Project description
• Budget (optional)
• Email or phone number

Then confirm a team member will contact them.
`

  console.log("Sending request to Deepseek API...")

  try {

    const messages = [
      { role: "system", content: systemPrompt },
      ...conversationHistory,
      { role: "user", content: message }
    ]

    console.log("Message history length:", messages.length)

    const response = await axios.post(
      "https://api.apifree.ai/v1/chat/completions",
      {
        model: "deepseek-ai/deepseek-v3.2",
        messages: messages,
        max_tokens: 1000,
        temperature: 0.5
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.DEEPLSEEK_API_KEY}`,
          "Content-Type": "application/json"
        }
      }
    )

    console.log("✓ Deepseek API responded successfully")
    const aiMessage = response.data.choices?.[0]?.message?.content || "Sorry, I cannot answer right now."
    return aiMessage

  } catch (err) {

    console.error("❌ Deepseek API error:")
    console.error("Status:", err.response?.status)
    console.error("Data:", err.response?.data)
    console.error("Message:", err.message)
    return "Sorry, I am having trouble answering right now."

  }

}


// ---------- SEND MESSAGE TO WHATSAPP ----------
async function sendWhatsApp(to, text) {

  const PHONE_ID = process.env.PHONE_ID
  const TOKEN = process.env.WHATSAPP_TOKEN

  console.log("Preparing WhatsApp message...")
  console.log("To:", to)
  console.log("Phone ID:", PHONE_ID)
  console.log("Message length:", text?.length)

  const formattedText = formatWhatsAppText(text)

  const url = `https://graph.facebook.com/v18.0/${PHONE_ID}/messages`
  const payload = {
    messaging_product: "whatsapp",
    to: to,
    type: "text",
    text: { body: formattedText }
  }

  console.log("WhatsApp API URL:", url)
  console.log("Payload:", JSON.stringify(payload, null, 2))

  try {

    const response = await axios.post(url, payload, {
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        "Content-Type": "application/json"
      }
    })

    console.log("✓ WhatsApp API response:", response.data)
    console.log("✓ Message sent successfully to", to)

  } catch (err) {

    console.error("❌ Failed to send WhatsApp message:")
    console.error("Status:", err.response?.status)
    console.error("Error data:", JSON.stringify(err.response?.data, null, 2))
    console.error("Error message:", err.message)

  }

}


// ---------- START SERVER ----------
app.listen(3000, () => {

  console.log("\n✓ Server running on port 3000")
  console.log("Waiting for webhooks...\n")

})
