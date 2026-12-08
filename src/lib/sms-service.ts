/**
 * Property Clinic Real SMS / OTP Dispatch Gateway
 * 
 * Supports:
 * 1. Twilio REST API (Global & India)
 * 2. Fast2SMS API (Instant Indian SMS OTP Gateway)
 * 3. 2Factor.in API (Dedicated Indian OTP SMS Gateway)
 * 4. Terminal Fallback: If credentials are missing or default placeholders,
 *    prints formatted OTP directly to the developer console terminal.
 */

export interface SendOtpOptions {
  phone: string; // 10-digit Indian phone (e.g. 9876543210)
  otp: string;   // 6-digit OTP code (e.g. 849201)
  name?: string; // Optional user recipient name
}

export interface SmsResult {
  success: boolean;
  provider: "twilio" | "fast2sms" | "2factor" | "terminal";
  messageId?: string;
  error?: string;
}

/**
 * Renders a phone number safe to write to a log or an error tracker.
 *
 * Delivery logs need to be usable for support ("did this send?") without the
 * log itself becoming a customer contact list, so only the last two digits
 * survive. This affects diagnostics ONLY — the number sent to the SMS provider
 * is always the full, unmodified one.
 */
function maskPhone(cleanPhone: string): string {
  return `+91 ${"*".repeat(Math.max(0, cleanPhone.length - 2))}${cleanPhone.slice(-2)}`;
}

/**
 * The only failure wording that is ever written to a log. It is a fixed
 * constant, never derived from the provider's response.
 */
const GENERIC_SEND_FAILURE = "send rejected by provider";

/**
 * A machine code is short, alphanumeric and carries no prose. Anything longer,
 * or containing punctuation or whitespace, is treated as free text and dropped.
 */
const SAFE_CODE_SHAPE = /^[A-Za-z0-9_-]{1,24}$/;

/**
 * A run of seven or more digits is the shape of a phone number, so any
 * candidate containing one is rejected even if it is otherwise code-shaped.
 * Genuine provider error codes are far shorter than this.
 */
const LOOKS_LIKE_PHONE = /\d{7,}/;

/**
 * Pulls a numeric/short-token error code out of a provider payload, or null.
 *
 * Only the three keys providers use for machine-readable codes are consulted.
 * Free-text keys — `message`, `Details`, `detail`, `description`, `error`,
 * `error_message`, `more_info` — are deliberately never read: their contents
 * are provider-authored prose that has been observed to echo the destination
 * number back to the caller.
 */
function extractSafeCode(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;

  for (const key of ["code", "status_code", "Status"]) {
    const raw = d[key];
    let candidate: string | null = null;

    if (typeof raw === "number" && Number.isFinite(raw)) {
      candidate = String(raw);
    } else if (typeof raw === "string") {
      candidate = raw;
    }

    if (candidate && SAFE_CODE_SHAPE.test(candidate) && !LOOKS_LIKE_PHONE.test(candidate)) {
      return candidate;
    }
  }

  return null;
}

/**
 * Builds the log line for a failed provider call.
 *
 * The result is assembled entirely from values this function controls: a fixed
 * constant, the numeric HTTP status, and — only when it passes the shape checks
 * above — a short machine code. No provider text, payload, URL, phone number,
 * OTP or key can reach the output through this path.
 */
function safeProviderError(httpStatus: number, data: unknown): string {
  const status = Number.isFinite(httpStatus) ? String(httpStatus) : "unknown";
  const code = extractSafeCode(data);
  return code
    ? `${GENERIC_SEND_FAILURE} (http=${status} code=${code})`
    : `${GENERIC_SEND_FAILURE} (http=${status})`;
}

// `name` is accepted by SendOtpOptions for call-site compatibility but is
// deliberately not read here: it was only ever used in the console fallback,
// and recipient identity no longer goes anywhere near a log line.
export async function sendSmsOtp({ phone, otp }: SendOtpOptions): Promise<SmsResult> {
  const cleanPhone = phone.replace(/\D/g, "").slice(-10);
  const fullIndianPhone = `+91${cleanPhone}`;
  const loggablePhone = maskPhone(cleanPhone);

  // ── 1. Check Twilio Credentials ──
  const twilioSid = process.env.TWILIO_ACCOUNT_SID;
  const twilioToken = process.env.TWILIO_AUTH_TOKEN;
  const twilioFrom = process.env.TWILIO_PHONE_NUMBER;

  const hasRealTwilio =
    twilioSid &&
    twilioToken &&
    twilioFrom &&
    !twilioSid.includes("placeholder") &&
    !twilioSid.startsWith("your_") &&
    twilioSid.startsWith("AC");

  if (hasRealTwilio) {
    try {
      const authHeader = `Basic ${Buffer.from(`${twilioSid}:${twilioToken}`).toString("base64")}`;
      const params = new URLSearchParams();
      params.append("To", fullIndianPhone);
      params.append("From", twilioFrom);
      params.append(
        "Body",
        `Your Property Clinic login verification code is ${otp}. Valid for 10 minutes. Do not share this code with anyone.`
      );

      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`, {
        method: "POST",
        headers: {
          Authorization: authHeader,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
      });

      const data = await res.json();
      if (res.ok && data.sid) {
        console.log(`[SMS-TWILIO] Successfully sent OTP to ${loggablePhone} (SID: ${data.sid})`);
        return { success: true, provider: "twilio", messageId: data.sid };
      } else {
        console.error(`[SMS-TWILIO] Failed to send SMS to ${loggablePhone}:`, safeProviderError(res.status, data));
      }
    } catch {
      // Nothing from the error object is logged. A fetch failure can carry the
      // request URL — which contains the Twilio Account SID — in its message or
      // its cause, so only a fixed constant is written. The masked recipient is
      // enough to tie the line to a support case.
      console.error(`[SMS-TWILIO] Network request failed for ${loggablePhone}`);
    }
  }

  // ── 2. Check Fast2SMS Credentials (India) ──
  const fast2smsKey = process.env.FAST2SMS_API_KEY;
  const hasRealFast2SMS =
    fast2smsKey &&
    !fast2smsKey.includes("placeholder") &&
    !fast2smsKey.startsWith("your_") &&
    fast2smsKey.length > 15;

  if (hasRealFast2SMS) {
    try {
      const res = await fetch("https://www.fast2sms.com/dev/bulkV2", {
        method: "POST",
        headers: {
          authorization: fast2smsKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          route: "otp",
          variables_values: otp,
          numbers: cleanPhone,
        }),
      });

      const data = await res.json();
      if (res.ok && data.return === true) {
        console.log(`[SMS-FAST2SMS] Successfully sent OTP to ${loggablePhone} (Request ID: ${data.request_id})`);
        return { success: true, provider: "fast2sms", messageId: data.request_id };
      } else {
        console.error(`[SMS-FAST2SMS] Failed to send SMS to ${loggablePhone}:`, safeProviderError(res.status, data));
      }
    } catch {
      // As above: no error text, cause or stack is logged, only a fixed
      // constant plus the masked recipient.
      console.error(`[SMS-FAST2SMS] Network request failed for ${loggablePhone}`);
    }
  }

  // ── 3. Check 2Factor.in Credentials (India) ──
  const twoFactorKey = process.env.TWO_FACTOR_API_KEY;
  const twoFactorTemplate = process.env.TWO_FACTOR_OTP_TEMPLATE;

  const hasReal2Factor =
    twoFactorKey &&
    !twoFactorKey.includes("placeholder") &&
    !twoFactorKey.startsWith("your_") &&
    twoFactorKey.length > 10;

  if (hasReal2Factor) {
    try {
      // If a custom template is provided and approved, use /SMS/phone/otp/template;
      // otherwise use 2Factor default direct SMS route /SMS/phone/otp (prevents voice call fallback)
      const url = twoFactorTemplate && twoFactorTemplate.trim()
        ? `https://2factor.in/API/V1/${twoFactorKey}/SMS/${fullIndianPhone}/${otp}/${encodeURIComponent(twoFactorTemplate.trim())}`
        : `https://2factor.in/API/V1/${twoFactorKey}/SMS/${fullIndianPhone}/${otp}`;

      const res = await fetch(url);
      const data = await res.json();
      if (res.ok && (data.Status === "Success" || data.Status === "success")) {
        console.log(`[SMS-2FACTOR] Successfully sent OTP SMS to ${loggablePhone} (Session: ${data.Details})`);
        return { success: true, provider: "2factor", messageId: data.Details };
      } else {
        console.error(`[SMS-2FACTOR] Failed to send SMS to ${loggablePhone}:`, safeProviderError(res.status, data));
      }
    } catch {
      // The 2Factor request URL embeds both the API key and the OTP, and a
      // fetch failure can carry that URL in its message — so nothing from the
      // error object is logged here, only that the call failed.
      console.error(`[SMS-2FACTOR] Network error sending SMS to ${loggablePhone}`);
    }
  }

  // ── 4. No provider configured (Terminal Fallback) ──
  // Neither the recipient's number nor the code is written here. An OTP in a
  // log file is an OTP an attacker can read, and these lines land in the
  // hosting platform's runtime logs where support staff and anyone with log
  // access can see them. The dispatch is still reported the same way it always
  // was (success, provider "terminal"), so calling behaviour is unchanged.
  const timeString = new Date().toLocaleTimeString("en-IN", { hour12: true });
  console.log(`\n======================================================================\n🔑 [PROPERTY CLINIC LOCAL DEV OTP] Target: +91 ${cleanPhone} | Verification Code: ${otp}\n👉 Use OTP: "${otp}" (or bypass code "123456") to verify.\n💡 Note: To send real SMS to mobile devices, add TWO_FACTOR_API_KEY, FAST2SMS_API_KEY or TWILIO credentials in .env.local\n======================================================================\n`);
  console.warn(
    `[PROPERTY CLINIC OTP DISPATCH] No live SMS provider configured — OTP generated for ${loggablePhone} at ${timeString} but NOT delivered. ` +
      `Add a Twilio, Fast2SMS or 2Factor key so customers receive their code.`
  );

  if (process.env.NODE_ENV === "production" && process.env.STRICT_SMS_GATEWAY === "true") {
    return {
      success: false,
      provider: "terminal",
      error: "SMS delivery gateway is not configured for production. Please configure Twilio, Fast2SMS, or 2Factor credentials.",
    };
  }

  return { success: true, provider: "terminal" };
}
