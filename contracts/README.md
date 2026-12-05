# /contracts — CredentialRegistry (owner: Khawlah)

| | |
|---|---|
| Network | Sepolia testnet |
| Contract address | `0x6FFF5e1F814228c0048053821D9C3b38F570383e` |
| Etherscan (verified ✅) | https://sepolia.etherscan.io/address/0x6FFF5e1F814228c0048053821D9C3b38F570383e#code |
| Deploy tx | `0xb4f4bad87ff7ae98ab6310491d1e517942d89d6ce54d35ec7c57b84574f729bb` (block 12276384) |
| Also verified on | Sourcify (exact match) · Blockscout |
| Institution wallet | `0xE42Cf1661c43A034193134620783D66F20DD67Ac` |
| instCode / name | `abbdadfb` / `KFUPM-abbdadfb` |
| Compiler (deployed) | Solidity `0.8.34+commit.80d5c536`, optimizer **off**, EVM = compiler default |

## Files

| File | What |
|---|---|
| `CredentialRegistry.sol` | the smart contract |
| `abi.json` | ABI for the frontend (`new ethers.Contract(address, abi, signer)`) |
| `test/run-tests.mjs` | local tests for every demo case: **43/43 pass** |
| `test/credential-fixture.js` | copy of the hashing rule, used only by the tests |

Run the tests: `cd contracts && npm install && npm test` (tests compile with solc 0.8.24; same source)

## Functions

| Function | Who | Result |
|---|---|---|
| `issueCredential(id, hash, holder, signature)` | institution only | stores hash + signature; rejects a signature that is not from the institution |
| `revokeCredential(id)` | institution only | status → Revoked; record stays on-chain |
| `verifyCredential(id, hash)` | anyone, free | `(exists, isActive, hashMatches)`; unknown ID → `(false, false, false)` |
| `getCredentialDetails(id)` | anyone | hash, issuer, holder, issueDate, revokeDate, "Active"/"Revoked", signature |
| `isSignedByInstitution(hash, signature)` | anyone | on-chain signature check (`ecrecover`) |
| `verifyWithFee(id, hash)` | anyone, payable | same result; fee stays in the contract; emits `FeePaid` + `CredentialVerified` |
| `withdrawFees()` | institution only | sends all collected fees to the institution (checks-effects-interactions) |
| `computeCredentialHash(name, studentID, program, gradDate, gpa)` | anyone, view | same salted hash as the frontend, for testing in Remix |
| `institution()`, `institutionName()`, `instCode()`, `verificationFee()`, `collectedFees()` | anyone | deployment info |

Errors: `Only institution`, `ID exists`, `Not found`, `Already revoked`, `Invalid signature`, `Fee too low`, `No fees`.
Events: `CredentialIssued`, `CredentialRevoked`, `CredentialVerified`, `FeePaid`, `FeesWithdrawn`, `VerificationFeeChanged`.

## Frontend usage (for Fatemah)

```js
const contract = new ethers.Contract(ADDRESS, abi, signer);
const [exists, isActive, hashMatches] = await contract.verifyCredential(id, hash);
const fee = await contract.verificationFee();
await (await contract.verifyWithFee(id, hash, { value: fee })).wait();
```

## Deploy (Remix + MetaMask)

1. Remix → new file `CredentialRegistry.sol` → paste the contract.
2. **Solidity Compiler**: version **0.8.24**, leave optimization **off** → Compile.
3. **Deploy & Run**: Environment **Injected Provider – MetaMask**, MetaMask on **Sepolia**, the **institution account** selected.
4. Constructor arguments:
   - `_instCode`: `abbdadfb`
   - `_institutionName`: `KFUPM-abbdadfb`
   - `_verificationFee`: `100000000000000` (= 0.0001 ETH)
5. **Deploy** → confirm in MetaMask → wait for the green tick → copy the address.

## Verify on Etherscan

**Easiest:** Remix → **Plugin Manager** → activate **Contract Verification** → choose Sepolia + Etherscan → paste the address → Verify.

**By hand:** Etherscan contract page → **Contract** → **Verify and Publish** →
compiler type *Solidity (Single file)*, version *v0.8.24*, license *MIT* → paste the code →
optimization **No** → constructor arguments are usually detected automatically → Verify.

After verifying: **Read Contract → institutionName** shows `KFUPM-abbdadfb` (screenshot for report §5 + demo D1).
