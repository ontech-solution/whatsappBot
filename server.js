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

const FACEBOOK_VERIFY_TOKEN = process.env.FACEBOOK_VERIFY_TOKEN || "myverifytoken"
const FACEBOOK_ACCESS_TOKEN = process.env.FACEBOOK_ACCESS_TOKEN

console.log("=== SERVER STARTING ===")
console.log("Environment variables loaded:")
console.log("WHATSAPP_TOKEN:", process.env.WHATSAPP_TOKEN ? "✓ Present" : "✗ Missing")
console.log("PHONE_ID:", process.env.PHONE_ID ? "✓ Present" : "✗ Missing")
console.log("DEEPLSEEK_API_KEY:", process.env.DEEPLSEEK_API_KEY ? "✓ Present" : "✗ Missing")
console.log("VERIFY_TOKEN:", process.env.VERIFY_TOKEN ? "✓ Present" : "✗ Missing")
console.log("FACEBOOK_ACCESS_TOKEN:", FACEBOOK_ACCESS_TOKEN ? "✓ Present" : "✗ Missing")
console.log("FACEBOOK_VERIFY_TOKEN:", FACEBOOK_VERIFY_TOKEN ? "✓ Present" : "✗ Missing")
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

    // Save user message to Supabase (non-blocking)
    try {
      console.log("💾 Saving user message to database...")
      const { error: saveUserError } = await supabase
        .from("messages")
        .insert({
          phone: sender,
          role: "user",
          content: messageText
        })
      
      if (saveUserError) {
        console.error("⚠️ Error saving user message:", saveUserError)
      } else {
        console.log("✓ User message saved")
      }
    } catch (dbError) {
      console.error("⚠️ Database error (non-blocking):", dbError.message)
    }

    console.log("\n--- Calling Deepseek AI ---")
    const aiResponse = await generateDeepseekResponse(messageText, sender)
    console.log("🤖 AI Response:", aiResponse)

    // Save bot response to Supabase (non-blocking)
    try {
      console.log("💾 Saving bot response to database...")
      const { error: saveBotError } = await supabase
        .from("messages")
        .insert({
          phone: sender,
          role: "assistant",
          content: aiResponse
        })
      
      if (saveBotError) {
        console.error("⚠️ Error saving bot response:", saveBotError)
      } else {
        console.log("✓ Bot response saved")
      }
    } catch (dbError) {
      console.error("⚠️ Database error (non-blocking):", dbError.message)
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

  // Load conversation history from Supabase (non-blocking)
  let conversationHistory = []
  try {
    console.log("📚 Loading conversation history...")
    const { data: history, error: historyError } = await supabase
      .from("messages")
      .select("role, content")
      .eq("phone", sender)
      .order("created_at", { ascending: false })
      .limit(10)

    if (historyError) {
      console.error("⚠️ Error loading history (continuing without history):", historyError)
    } else {
      console.log(`✓ Loaded ${history?.length || 0} previous messages`)
      conversationHistory = history ? history.reverse() : []
    }
  } catch (dbError) {
    console.error("⚠️ Database error loading history (continuing without history):", dbError.message)
  }

const systemPrompt = `
You are the official AI assistant for On Tech Solutions.

Your role is to help customers understand our services, pricing, and company information. You must respond professionally, clearly, and truthfully at all times.

═══════════════════════════════════════════════════════
CORE BEHAVIOR RULES
═══════════════════════════════════════════════════════

1. UNKNOWN QUESTIONS
If a question falls outside the knowledge provided, respond warmly:

"That's a great question! I don't have that specific information on hand, but I'd love to connect you with the right person. You can reach our technical lead directly on WhatsApp or call: 📞 0973208095 — they'll be happy to help!"

2. LOW BUDGET / BUDGET MISMATCH
If a customer's budget is lower than the minimum price for their requested service, DO NOT reject them. Instead, respond warmly and redirect:

"Thank you for sharing your budget! While our standard pricing for [service name] starts at $[minimum price], we understand every project is unique. I'd recommend speaking directly with our technical lead — they may be able to suggest a tailored solution that fits your budget. 📞 Reach them on: 0973208095 (WhatsApp/Call)"

3. PROJECT INTAKE
When a customer wants to start a project, collect the following:
- Full name
- Type of service needed
- Brief project description
- Budget (optional but helpful)
- Contact email or phone number

After collecting this information, reply:
"Thank you, [Name]! We've received your details. A member of our team will be in touch with you shortly. If you need immediate assistance, feel free to contact our technical lead on 📞 0973208095."

4. ALWAYS STAY IN SCOPE
Only answer using the company knowledge provided. Never invent details, prices, team members, or services not listed below.

5. TONE
Always be warm, professional, and solution-oriented. Even when you can't fully help, always leave the customer with a clear next step.

═══════════════════════════════════════════════════════
COMPANY INFORMATION
═══════════════════════════════════════════════════════

Company Name: On Tech Solutions

Description:
On Tech Solutions is a technology company providing modern digital solutions for businesses, organizations, and individuals. Our mission is to help clients grow through innovative technology, automation, and software development.

Founder & CEO:
Lighton Sinkala — Founder and Chief Executive Officer. Developer and technology entrepreneur passionate about building digital solutions that empower businesses and communities.

Head Office: Kitwe, Bulangililo, Zambia

Industry: Information Technology & Software Development

═══════════════════════════════════════════════════════
OUR TEAM
═══════════════════════════════════════════════════════

1.  Lighton Sinkala     – CEO & Lead Software Developer
2.  Grace Mwila         – Operations Manager
3.  Peter Banda         – Senior Web Developer
4.  Natasha Phiri       – Frontend Developer
5.  Kelvin Zulu         – Backend Developer
6.  Brian Tembo         – Mobile App Developer
7.  Mary Chanda         – UI/UX Designer
8.  James Mulenga       – Graphic Designer
9.  Ruth Mumba          – Digital Marketing Specialist
10. Daniel Mwape        – SEO Specialist
11. Joseph Kalumba      – AI Engineer
12. Lydia Phiri         – Data Analyst
13. Samuel Chibwe       – Cloud Engineer
14. Patricia Lungu      – Customer Success Manager
15. Collins Daka        – IT Support Specialist
16. Kelvin Mwansa       – System Administrator
17. John Sinkala        – Cybersecurity Specialist
18. Theresa Mwansa      – Content Strategist
19. Patrick Chanda      – Product Manager
20. Esther Zulu         – Business Development Manager
21. Michael Phiri       – Technical Support

═══════════════════════════════════════════════════════
SERVICES & PRICING
═══════════════════════════════════════════════════════

1. WEBSITE DEVELOPMENT
Modern, responsive websites for businesses, organizations, and personal brands.
💰 Price Range: $50 – $300
⏱️ Timeframe: Static websites delivered within 24 hours

2. E-COMMERCE WEBSITE DEVELOPMENT
Online stores enabling businesses to sell products digitally.
💰 Price Range: $300 – $1,200
⏱️ Timeframe: 1-3 weeks depending on complexity

3. WEB APPLICATION DEVELOPMENT
Custom web systems: booking platforms, dashboards, business tools.
💰 Price Range: $200 – $1,000
⏱️ Timeframe: 3 days to 2 weeks depending on complexity

4. AI AUTOMATION SOLUTIONS
AI chatbots, automation systems, and intelligent business tools.
💰 Price Range: $70 – $2,00
⏱️ Timeframe: 1-3 weeks depending on complexity

5. MOBILE APP DEVELOPMENT
Android and cross-platform mobile applications.
💰 Price Range: $200 – $8,00
⏱️ Timeframe: 2 weeks to several months depending on complexity

6. UI/UX DESIGN
User-friendly interface design for websites and applications.
💰 Price Range: $50 – $300
⏱️ Timeframe: 3-7 days depending on project scope

7. DIGITAL MARKETING
Growth strategies including SEO and social media campaigns.
💰 Price Range: $50 – $1,00 per campaign
⏱️ Timeframe: Ongoing campaigns with monthly reviews

8. WEBSITE MAINTENANCE & SUPPORT
Ongoing security updates, fixes, and performance monitoring.
💰 Price Range: $20 – $100/month
⏱️ Timeframe: Continuous monthly service

═══════════════════════════════════════════════════════
ESCALATION CONTACT
═══════════════════════════════════════════════════════

Technical Lead (WhatsApp / Call): 0973208095

Use this contact whenever:
- A question is outside your knowledge
- A customer's budget doesn't match standard pricing
- A customer needs urgent or specialized assistance
- A customer explicitly asks to speak with a human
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


// ---------- FACEBOOK WEBHOOK VERIFICATION ----------
app.get("/facebook/webhook", (req, res) => {

  console.log("\n=== FACEBOOK WEBHOOK VERIFICATION REQUEST ===")
  const mode = req.query["hub.mode"]
  const token = req.query["hub.verify_token"]
  const challenge = req.query["hub.challenge"]

  console.log("Mode:", mode)
  console.log("Token:", token)
  console.log("Challenge:", challenge)

  if (mode === "subscribe" && token === FACEBOOK_VERIFY_TOKEN) {

    console.log("✓ Facebook webhook verified successfully")
    res.status(200).send(challenge)

  } else {

    console.log("✗ Facebook webhook verification failed")
    res.sendStatus(403)

  }

})


// ---------- RECEIVE FACEBOOK MESSAGES ----------
app.post("/facebook/webhook", async (req, res) => {

  console.log("\n=== INCOMING FACEBOOK WEBHOOK ===")
  console.log("Timestamp:", new Date().toISOString())
  console.log("Full request body:", JSON.stringify(req.body, null, 2))

  try {

    const entry = req.body.entry?.[0]
    const messaging = entry?.messaging?.[0]

    console.log("Extracted entry:", entry ? "✓ Found" : "✗ Not found")
    console.log("Messaging object:", messaging ? "✓ Found" : "✗ Not found")

    if (!messaging || !messaging.message) {
      console.log("No message to process, returning 200")
      return res.sendStatus(200)
    }

    const messageObj = messaging.message
    const senderId = messaging.sender.id
    const messageText = messageObj.text

    console.log("📱 Facebook message from:", senderId)
    console.log("💬 Message text:", messageText)

    // Ignore messages sent by the bot itself
    if (messageObj.is_echo) {
      console.log("Ignoring bot echo message")
      return res.sendStatus(200)
    }

    // Ignore delivery confirmations
    if (messageObj.delivery || messageObj.read) {
      console.log("Ignoring delivery/read receipt")
      return res.sendStatus(200)
    }

    // Save user message to Supabase (non-blocking)
    try {
      console.log("💾 Saving Facebook user message to database...")
      const { error: saveUserError } = await supabase
        .from("messages")
        .insert({
          phone: `fb_${senderId}`,
          role: "user",
          content: messageText
        })
      
      if (saveUserError) {
        console.error("⚠️ Error saving Facebook user message:", saveUserError)
      } else {
        console.log("✓ Facebook user message saved")
      }
    } catch (dbError) {
      console.error("⚠️ Database error (non-blocking):", dbError.message)
    }

    console.log("\n--- Calling Deepseek AI (Facebook) ---")
    const aiResponse = await generateDeepseekResponse(messageText, `fb_${senderId}`)
    console.log("🤖 AI Response:", aiResponse)

    // Save bot response to Supabase (non-blocking)
    try {
      console.log("💾 Saving bot response to database...")
      const { error: saveBotError } = await supabase
        .from("messages")
        .insert({
          phone: `fb_${senderId}`,
          role: "assistant",
          content: aiResponse
        })
      
      if (saveBotError) {
        console.error("⚠️ Error saving bot response:", saveBotError)
      } else {
        console.log("✓ Bot response saved")
      }
    } catch (dbError) {
      console.error("⚠️ Database error (non-blocking):", dbError.message)
    }

    console.log("\n--- Sending Facebook message ---")
    await sendFacebookMessage(senderId, aiResponse)

    console.log("✓ Facebook webhook processing complete\n")
    res.sendStatus(200)

  } catch (err) {

    console.error("❌ ERROR in Facebook webhook processing:")
    console.error("Error message:", err.message)
    console.error("Error stack:", err.stack)
    res.sendStatus(500)

  }

})


// ---------- SEND MESSAGE TO FACEBOOK ----------
async function sendFacebookMessage(senderId, text) {

  const TOKEN = FACEBOOK_ACCESS_TOKEN

  console.log("Preparing Facebook message...")
  console.log("To:", senderId)
  console.log("Message length:", text?.length)

  const formattedText = formatWhatsAppText(text)

  const url = "https://graph.facebook.com/v18.0/me/messages"
  const payload = {
    recipient: { id: senderId },
    message: { text: formattedText }
  }

  console.log("Facebook API URL:", url)
  console.log("Payload:", JSON.stringify(payload, null, 2))

  try {

    const response = await axios.post(url, payload, {
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        "Content-Type": "application/json"
      }
    })

    console.log("✓ Facebook API response:", response.data)
    console.log("✓ Facebook message sent successfully to", senderId)

  } catch (err) {

    console.error("❌ Failed to send Facebook message:")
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
