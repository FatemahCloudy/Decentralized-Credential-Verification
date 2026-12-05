// Local test of every demo case (D1–D8b) on an in-memory chain.
import fs from "node:fs";
import solc from "solc";
import ganache from "ganache";
import { BrowserProvider, ContractFactory, Contract, Wallet, NonceManager, keccak256, toUtf8Bytes, parseEther } from "ethers";
import { INST_CODE, INSTITUTION_NAME, PROGRAM, hashCredential, signCredentialHash, recoverSigner, isSignedBy } from "./credential-fixture.js";

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) { pass++; console.log("  PASS", msg); } else { fail++; console.log("  FAIL", msg); } };
const expectRevert = async (p, reason, msg) => {
  try { await (await p).wait?.(); ok(false, msg + " (did not revert)"); }
  catch (e) { const m = [e.reason, e.shortMessage, e.message, JSON.stringify(e.info ?? "")].join(" | "); const hit = m.includes(reason); ok(hit, `${msg} -> "${reason}"`); if (!hit) console.log("     got:", m.slice(0, 300)); }
};

// 0. instCode derivation
const ids = ["202247320", "202272760"].sort().join("");
ok(keccak256(toUtf8Bytes(ids)).slice(2, 10) === INST_CODE, `instCode = ${INST_CODE}`);

// Compile
const src = fs.readFileSync(new URL("../CredentialRegistry.sol", import.meta.url), "utf8");
const out = JSON.parse(solc.compile(JSON.stringify({
  language: "Solidity",
  sources: { "CredentialRegistry.sol": { content: src } },
  settings: { optimizer: { enabled: true, runs: 200 }, outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } } },
})));
const errs = (out.errors || []).filter(e => e.severity === "error");
if (errs.length) { console.log(errs.map(e => e.formattedMessage).join("\n")); process.exit(1); }
const warns = (out.errors || []).filter(e => e.severity === "warning");
console.log(`Compiled OK (${warns.length} warnings)`);
warns.forEach(w => console.log(w.formattedMessage));
const art = out.contracts["CredentialRegistry.sol"].CredentialRegistry;
fs.writeFileSync(new URL("../abi.json", import.meta.url), JSON.stringify(art.abi, null, 2));

// Chain + wallets
const keys = [1, 2, 3, 4].map(() => Wallet.createRandom().privateKey);
const provider = new BrowserProvider(ganache.provider({
  logging: { quiet: true }, chain: { vmErrorsOnRPCResponse: true },
  wallet: { accounts: keys.map(k => ({ secretKey: k, balance: "0x56BC75E2D63100000" })) },
}), undefined, { cacheTimeout: -1 });  // no request caching -> fresh nonces
const [institution, outsider, holder, verifier] = keys.map(k => new Wallet(k, provider));

// Constructor checks
const factory = new ContractFactory(art.abi, art.evm.bytecode.object, institution);
await expectRevert(factory.deploy(INST_CODE, "KFUPM-wrong", 0), "Name must be KFUPM- + instCode", "Constructor rejects wrong name");

const FEE = parseEther("0.0001");
const reg = await factory.deploy(INST_CODE, INSTITUTION_NAME, FEE);
await reg.waitForDeployment();

console.log("\nD1 Deployment");
ok(await reg.institution() === await institution.getAddress(), "institution = deployer wallet");
ok(await reg.institutionName() === "KFUPM-abbdadfb", "institutionName = KFUPM-abbdadfb");
ok(await reg.instCode() === "abbdadfb", "instCode = abbdadfb");

console.log("\nD2 Issue");
const data = { name: "Sara Ahmed", studentID: "S-1001", program: PROGRAM, gradDate: "2026-12-20", gpa: "3.8" };
const h = hashCredential(data);
const sig = await signCredentialHash(institution, h);
console.log("  hash:", h);
const tx = await reg.issueCredential("CRED-08-001", h, await holder.getAddress(), sig);
const rc = await tx.wait();
ok(rc.status === 1, "issue tx confirmed");
const ev = rc.logs.map(l => reg.interface.parseLog(l)).find(e => e?.name === "CredentialIssued");
ok(ev && ev.args.instCode === "abbdadfb", "CredentialIssued event carries instCode");
const d = await reg.getCredentialDetails("CRED-08-001");
ok(d.credentialHash === h && d.issuer === await institution.getAddress() && d.holder === await holder.getAddress(), "stored hash / issuer / holder correct");
ok(d.status === "Active" && d.issueDate > 0n, "status Active + issue date set");
ok(hashCredential({ ...data, gpa: "3.80", name: " Sara Ahmed " }) === h, "normalization: '3.8' = '3.80', spaces ignored");
ok(await reg.computeCredentialHash("Sara Ahmed", "S-1001", PROGRAM, "2026-12-20", "3.80") === h, "Solidity computeCredentialHash = JS hashCredential (same encoding)");

console.log("\nD3 Verify OK");
let v = await reg.connect(verifier).verifyCredential("CRED-08-001", hashCredential(data));
ok(v.exists && v.isActive && v.hashMatches, "exists + active + hash matches");
ok(recoverSigner(h, d.signature) === await institution.getAddress(), "off-chain: signer = institution (ethers.verifyMessage)");
ok(await reg.isSignedByInstitution(h, d.signature), "on-chain: isSignedByInstitution = true");

console.log("\nD4 Tamper");
const tampered = hashCredential({ ...data, gpa: "3.95" });
v = await reg.verifyCredential("CRED-08-001", tampered);
ok(v.exists && v.isActive && !v.hashMatches, "GPA changed -> hashMatches = false");
v = await reg.verifyCredential("CRED-08-001", hashCredential({ ...data, gradDate: "2027-01-10" }));
ok(!v.hashMatches, "date changed -> hashMatches = false");

console.log("\nD5 Unknown ID");
v = await reg.verifyCredential("CRED-08-999", h);
ok(!v.exists && !v.isActive && !v.hashMatches, "unknown ID -> (false, false, false)");
await expectRevert(reg.getCredentialDetails("CRED-08-999"), "Not found", "details of unknown ID");

console.log("\nD6 Access control");
const sigOut = await signCredentialHash(outsider, h);
await expectRevert(reg.connect(outsider).issueCredential("CRED-08-002", h, await holder.getAddress(), sigOut), "Only institution", "outsider issue");
await expectRevert(reg.connect(outsider).revokeCredential("CRED-08-001"), "Only institution", "outsider revoke");
await expectRevert(reg.issueCredential("CRED-08-002", h, await holder.getAddress(), sigOut), "Invalid signature", "institution with someone else's signature");
await expectRevert(reg.issueCredential("CRED-08-001", h, await holder.getAddress(), sig), "ID exists", "re-issue same ID");
ok(!(await reg.verifyCredential("CRED-08-002", h)).exists, "no credential created");
ok((await reg.getCredentialDetails("CRED-08-001")).status === "Active", "existing credential unchanged");
ok(!isSignedBy(h, sigOut, await institution.getAddress()), "outsider signature fails off-chain check");

console.log("\nD8b Fee (before revoke)");
await expectRevert(reg.connect(verifier).verifyWithFee("CRED-08-001", h, { value: 1n }), "Fee too low", "fee too low");
await expectRevert(reg.withdrawFees.staticCall(), "No fees", "withdraw with nothing collected");
const regAddr = await reg.getAddress();
const feeTx = await reg.connect(verifier).verifyWithFee("CRED-08-001", h, { value: FEE });
const feeRc = await feeTx.wait();
const instBefore = await provider.getBalance(institution.address, feeRc.blockNumber - 1);
const instAfter = await provider.getBalance(institution.address, feeRc.blockNumber);
ok(instAfter === instBefore, "pull pattern: institution balance unchanged when the fee is paid");
ok(await provider.getBalance(regAddr, feeRc.blockNumber) === FEE && await reg.collectedFees() === FEE, "fee stays in the contract (collectedFees = 0.0001 ETH)");
const feeEvents = feeRc.logs.map(l => reg.interface.parseLog(l)).filter(Boolean);
ok(feeEvents.some(e => e.name === "FeePaid"), "FeePaid event emitted");
const cv = feeEvents.find(e => e.name === "CredentialVerified");
ok(cv && cv.args.exists && cv.args.isActive && cv.args.hashMatches && cv.args.verifier === verifier.address, "CredentialVerified event carries the result + verifier");
const fv = await reg.connect(verifier).verifyWithFee.staticCall("CRED-08-001", h, { value: FEE });
ok(fv.exists && fv.isActive && fv.hashMatches, "verifyWithFee returns the same result");
await expectRevert(reg.connect(outsider).withdrawFees.staticCall(), "Only institution", "outsider cannot withdraw fees");
const wTx = await reg.withdrawFees();
const wRc = await wTx.wait();
const gas = wRc.gasUsed * wRc.gasPrice;
const iB = await provider.getBalance(institution.address, wRc.blockNumber - 1);
const iA = await provider.getBalance(institution.address, wRc.blockNumber);
ok(iA - iB + gas === FEE, "withdrawFees: institution receives 0.0001 ETH");
ok(await provider.getBalance(regAddr, wRc.blockNumber) === 0n && await reg.collectedFees() === 0n, "contract balance + collectedFees back to 0");
ok(wRc.logs.map(l => reg.interface.parseLog(l)).some(e => e?.name === "FeesWithdrawn"), "FeesWithdrawn event emitted");
await expectRevert(reg.withdrawFees.staticCall(), "No fees", "second withdraw has nothing left");
await expectRevert(reg.connect(outsider).setVerificationFee(0), "Only institution", "outsider cannot change fee");

console.log("\nD7 Revoke + verify again");
const rtx = await reg.revokeCredential("CRED-08-001");
ok((await rtx.wait()).status === 1, "revoke tx confirmed");
v = await reg.verifyCredential("CRED-08-001", hashCredential(data));
ok(v.exists && !v.isActive && v.hashMatches, "original data: exists, NOT active, hash still matches");
const d2 = await reg.getCredentialDetails("CRED-08-001");
ok(d2.status === "Revoked" && d2.revokeDate > 0n && d2.credentialHash === h, "history kept: Revoked + revoke date + same hash");
await expectRevert(reg.revokeCredential.staticCall("CRED-08-001"), "Already revoked", "revoke twice");

console.log("\nSignature edge cases");
ok(await reg.recoverSigner(h, "0x1234") === "0x0000000000000000000000000000000000000000", "malformed signature -> address(0)");

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
