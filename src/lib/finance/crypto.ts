import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

function getEncryptionSecret() {
  const raw =
    process.env.FINANCE_SQL_CREDENTIALS_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    process.env.AUTH_SECRET ||
    "dev-only-local-sql-credential-secret";

  return createHash("sha256").update(raw).digest();
}

export function encryptSecret(value: string) {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, getEncryptionSecret(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return `${iv.toString("base64")}:${authTag.toString("base64")}:${ciphertext.toString("base64")}`;
}

export function decryptSecret(payload: string) {
  const [ivEncoded, authTagEncoded, ciphertextEncoded] = payload.split(":");

  if (!ivEncoded || !authTagEncoded || !ciphertextEncoded) {
    throw new Error("Stored SQL credential is malformed.");
  }

  const decipher = createDecipheriv(
    ALGORITHM,
    getEncryptionSecret(),
    Buffer.from(ivEncoded, "base64"),
  );
  decipher.setAuthTag(Buffer.from(authTagEncoded, "base64"));

  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(ciphertextEncoded, "base64")),
    decipher.final(),
  ]);

  return plaintext.toString("utf8");
}

export function maskCredential(value: string) {
  if (!value) {
    return "";
  }

  if (value.length <= 10) {
    return `${value.slice(0, 2)}***${value.slice(-2)}`;
  }

  return `${value.slice(0, 6)}...${value.slice(-4)}`;
}
