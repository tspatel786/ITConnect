/**
 * CI Guard: Enforces that no SMS, Twilio, MSG91, or send-otp-sms code exists in the repository.
 */
const fs = require('fs');
const path = require('path');

const FORBIDDEN_PATTERNS = [
  /send-otp-sms/i,
  /MSG91_AUTH_KEY/i,
  /TWILIO_ACCOUNT_SID/i,
  /TWILIO_AUTH_TOKEN/i,
  /signInWithOtp\s*\(\s*\{\s*phone/i,
];

const SCAN_DIRS = [
  'apps/web/src',
  'apps/mobile/lib',
  'supabase/functions',
];

let violations = 0;

function scanDir(dir) {
  if (!fs.existsSync(dir)) return;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanDir(fullPath);
    } else if (entry.isFile() && /\.(tsx?|dart|jsx?|json|yaml|yml)$/.test(entry.name)) {
      const content = fs.readFileSync(fullPath, 'utf8');
      for (const pattern of FORBIDDEN_PATTERNS) {
        if (pattern.test(content)) {
          console.error(`[SMS GUARD VIOLATION] Forbidden pattern ${pattern} found in ${fullPath}`);
          violations++;
        }
      }
    }
  }
}

console.log('Running ITConnect SMS Guard scan...');
SCAN_DIRS.forEach(scanDir);

if (violations > 0) {
  console.error(`FAILED: ${violations} forbidden SMS reference(s) found in repository!`);
  process.exit(1);
} else {
  console.log('PASSED: Clean repository. No SMS or phone-auth patterns detected.');
  process.exit(0);
}
