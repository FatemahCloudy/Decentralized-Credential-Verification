// credential.js — ICS 440 Group 08 (owner: Khawlah)
// The ONE shared hashing function. Used by the institution page AND the verifier page.
// Do not change the field order or types without telling the other person (Notion Log).
//
// Browser use (plain HTML): add this import map before your module scripts
//   <script type="importmap">
//     { "imports": { "ethers": "https://cdn.jsdelivr.net/npm/ethers@6.13.4/+esm" } }
//   </script>
//   <script type="module"> import { hashCredential } from "../shared/credential.js"; </script>

import { AbiCoder, keccak256, getBytes, verifyMessage } from "ethers";

// Group 08 parameters
export const INST_CODE = "abbdadfb";               // first 8 hex of keccak256("202247320202272760")
export const INSTITUTION_NAME = "KFUPM-" + INST_CODE;
export const PROGRAM = "Software Engineering";      // 08 mod 5 = 3

// Fixed field order (instCode is always first = the salt)
const TYPES = ["string", "string", "string", "string", "string", "string"];

/**
 * Normalize the raw data so the same credential always gives the same hash.
 * - trims spaces
 * - GPA always with 2 decimals ("3.8" -> "3.80")
 * - graduation date as YYYY-MM-DD
 */
export function normalizeCredential({ name, studentID, program, gradDate, gpa }) {
  const g = Number(gpa);
  if (!Number.isFinite(g)) throw new Error("GPA must be a number");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(gradDate).trim())) throw new Error("gradDate must be YYYY-MM-DD");
  return {
    name: String(name).trim(),
    studentID: String(studentID).trim(),
    program: String(program).trim(),
    gradDate: String(gradDate).trim(),
    gpa: g.toFixed(2),
  };
}

/** ABI-encode the salted credential: (instCode, name, studentID, program, gradDate, gpa). */
export function encodeCredential(data) {
  const c = normalizeCredential(data);
  return AbiCoder.defaultAbiCoder().encode(TYPES, [INST_CODE, c.name, c.studentID, c.program, c.gradDate, c.gpa]);
}

/** Salted credential hash (bytes32 hex string) — this is what goes on-chain. */
export function hashCredential(data) {
  return keccak256(encodeCredential(data));
}

/** Institution signs the hash with its wallet (MetaMask shows a "Sign message" popup). */
export async function signCredentialHash(signer, credentialHash) {
  return signer.signMessage(getBytes(credentialHash));
}

/** Off-chain check: which wallet signed this hash? Compare it with the institution address. */
export function recoverSigner(credentialHash, signature) {
  return verifyMessage(getBytes(credentialHash), signature);
}

export function isSignedBy(credentialHash, signature, expectedAddress) {
  return recoverSigner(credentialHash, signature).toLowerCase() === expectedAddress.toLowerCase();
}
