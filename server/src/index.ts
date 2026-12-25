import dotenv from "dotenv";
dotenv.config();

import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import path from "path";
import rateLimit from "express-rate-limit";
import swaggerJsdoc from "swagger-jsdoc";
import swaggerUi from "swagger-ui-express";
import { sendEmail } from "./emailService";


const app = express();
const PORT = process.env.PORT || 3001;

function positiveInt(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

// Number of reverse proxies in front of this server. Without it every visitor
// behind the proxy shares one IP address, and so one rate limit.
const trustProxy = positiveInt(process.env.TRUST_PROXY, 0);
if (trustProxy > 0) app.set("trust proxy", trustProxy);

const perVisitorLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: positiveInt(process.env.EMAIL_LIMIT_PER_15_MIN, 10),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many test emails. Please try again in a few minutes." },
});

// Caps the damage if someone sends from many addresses.
const totalLimit = rateLimit({
  windowMs: 24 * 60 * 60 * 1000,
  limit: positiveInt(process.env.EMAIL_LIMIT_PER_DAY, 200),
  keyGenerator: () => "everyone",
  standardHeaders: false,
  legacyHeaders: false,
  message: { error: "The daily limit for test emails has been reached." },
});

const MAX_SUBJECT_LENGTH = 200;
// One plain address: no lists, display names or header line breaks.
const EMAIL_PATTERN = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;

const allowedOrigins = [
  "http://ejsviewer.sailorlabs.in",
  "https://ejsviewer.sailorlabs.in",
  "http://localhost:5153",
  "http://localhost:5154",
  "http://localhost:3001",
  "http://100.74.2.53:5153",
  "http://100.74.2.53:3001"
];

app.use(cors({
  origin: function (origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      console.warn(`CORS blocked for origin: ${origin}`);
      callback(null, false);
    }
  },
  credentials: true
}));
app.use(express.json({ limit: "1mb" }));

// Swagger configuration
const swaggerOptions = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "EJS Email Template API",
      version: "1.0.0",
      description: "API for sending emails using EJS templates",
    },
  },
  apis: ["./src/index.ts"], // Path to the API docs
};

const swaggerSpec = swaggerJsdoc(swaggerOptions);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
app.use("/api/api-docs", swaggerUi.serve as any, swaggerUi.setup(swaggerSpec) as any);

/**
 * @swagger
 * /api/send-email:
 *   post:
 *     summary: Send an email with HTML content
 *     description: Sends the HTML to one recipient. Limited per visitor and per day.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - html
 *               - recipientEmail
 *             properties:
 *               html:
 *                 type: string
 *                 description: The HTML content of the email
 *                 example: "<h1>Hello World</h1><p>This is a test email.</p>"
 *               recipientEmail:
 *                 type: string
 *                 format: email
 *                 description: The recipient's email address
 *                 example: "recipient@example.com"
 *               subject:
 *                 type: string
 *                 maxLength: 200
 *                 description: The subject line
 *                 example: "Welcome!"
 *     responses:
 *       200:
 *         description: Email sent successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 messageId:
 *                   type: string
 *                   description: The message ID of the sent email
 *                   example: "1234567890@example.com"
 *       400:
 *         description: Missing or invalid fields
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                 example: "Missing required fields: html, recipientEmail"
 *       429:
 *         description: Too many emails sent
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                   example: "Failed to send email"
 */
app.post("/api/send-email", perVisitorLimit, totalLimit, async (req: Request, res: Response) => {
  try {
    const { html, recipientEmail, subject } = req.body;

    if (
      typeof html !== "string" ||
      typeof recipientEmail !== "string" ||
      !html ||
      !recipientEmail
    ) {
      return res.status(400).json({
        error: "Missing required fields: html, recipientEmail",
      });
    }
    if (recipientEmail.length > 254 || !EMAIL_PATTERN.test(recipientEmail)) {
      return res
        .status(400)
        .json({ error: "Enter one valid recipient email address" });
    }
    if (subject !== undefined && typeof subject !== "string") {
      return res.status(400).json({ error: "The subject must be text" });
    }
    const cleanSubject = (subject ?? "").replace(/\s+/g, " ").trim();
    if (cleanSubject.length > MAX_SUBJECT_LENGTH) {
      return res.status(400).json({
        error: `The subject can have at most ${MAX_SUBJECT_LENGTH} characters`,
      });
    }

    const result = await sendEmail(
      html,
      recipientEmail,
      process.env.SMTP_EMAIL_FROM || "ejsviewer@mail.sailorlabs.in",
      cleanSubject || "Email from EJS Template"
    );
    res.json({ success: true, messageId: result.messageId });
  } catch (error) {
    console.error("Error sending email:", error);
    res.status(500).json({ error: "Failed to send email" });
  }
});

// Serve frontend dist directory
const frontendDist = path.join(__dirname, "../../dist");
console.log(`Serving static files from: ${frontendDist}`);
app.use(express.static(frontendDist));
app.get("*", (req, res) => {
  if (req.path.startsWith("/api")) {
    return res.status(404).json({ error: "API Route Not Found" });
  }
  res.sendFile(path.join(frontendDist, "index.html"), (err) => {
    if (err) {
      console.error(`Error sending index.html: ${err.message}`);
      res.status(404).send("Front-end build not found. Please ensure the app is built correctly.");
    }
  });
});

// Requests that body parsing rejects would otherwise get an HTML error page.
app.use(
  (
    err: Error & { status?: number },
    _req: Request,
    res: Response,
    next: NextFunction
  ) => {
    if (res.headersSent) return next(err);
    if (err.status === 413) {
      return res.status(413).json({ error: "The email is larger than 1 MB" });
    }
    const status = err.status && err.status < 500 ? err.status : 500;
    if (status === 500) console.error("Unexpected error:", err);
    res
      .status(status)
      .json({ error: status === 500 ? "Internal server error" : "Invalid request" });
  }
);

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Swagger UI available at http://localhost:${PORT}/api/api-docs`);
});
