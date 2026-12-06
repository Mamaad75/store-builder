import { createPublicKey, verify } from "node:crypto";
import { TOROB_PUBLIC_KEY_PEM, type SignatureCheck } from "../domain/token.js";

/** Ed25519 (EdDSA) signature check with Torob's public key (or, in tests, the key given). The key is parsed once. */
export function ed25519Check(publicKeyPem: string = TOROB_PUBLIC_KEY_PEM): SignatureCheck {
  const key = createPublicKey(publicKeyPem);
  return (signingInput, signature) => verify(null, Buffer.from(signingInput), key, signature);
}
