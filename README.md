# Decentralized Academic Credential Verification

**ICS 440 Cryptography — Group 08 project** · Fatemah Almarhoon (202272760) · Khawlah Almalki (202247320)

An institution issues academic credentials on the Ethereum **Sepolia** testnet. The blockchain stores only a **salted keccak256 hash** of each credential and the **institution's ECDSA signature**, never the student's raw data. Anyone can check in seconds that a credential is authentic, unaltered and not revoked, without contacting the university.

## Deployment

| Item | Value |
| --- | --- |
| Network | Ethereum Sepolia testnet |
| Contract | `CredentialRegistry` at [`0x6FFF5e1F814228c0048053821D9C3b38F570383e`](https://sepolia.etherscan.io/address/0x6FFF5e1F814228c0048053821D9C3b38F570383e#code) (verified, block 12276384) |
| Institution wallet | `0xE42Cf1661c43A034193134620783D66F20DD67Ac` (testnet only) |
| instCode (salt) | `abbdadfb` = first 8 hex chars of `keccak256("202247320202272760")` (member IDs sorted and joined) |
| Institution name | `KFUPM-abbdadfb` |
| Degree program | Software Engineering (group 08 → 8 mod 5 = 3) |

## How it works

1. **Hash (off-chain).** The data is normalised (trimmed, date `YYYY-MM-DD`, GPA with 2 decimals) and hashed:
   `keccak256(abi.encode(instCode, name, studentID, program, gradDate, gpa))`, all six fields as strings.
   `abi.encode` stores each field's length, so no separator is needed and fields cannot collide.
2. **Sign (off-chain).** The institution signs the hash in MetaMask (`personal_sign`, EIP-191).
3. **Issue (on-chain).** `issueCredential(id, hash, holder, signature)` is `onlyInstitution`, and the contract checks the signature with `ecrecover` before storing the record.
4. **Verify.** `verifyCredential(id, hash)` returns `(exists, isActive, hashMatches)`. The web page also recovers the signer and compares it with `institution()`.
5. **Revoke.** `revokeCredential(id)` changes the status to Revoked. The history stays on-chain.

More detail and a diagram: [`docs/architecture.md`](docs/architecture.md).

## Repository layout

| Folder | Content | Owner |
| --- | --- | --- |
| [`contracts/`](contracts/) | `CredentialRegistry.sol`, `abi.json`, 43 automated tests, deploy steps and Sepolia results | Khawlah |
| [`frontend/`](frontend/) | Institution page (hash, sign, issue, revoke, QR code) and verifier page (free / paid verify, QR scan) | Fatemah |
| [`docs/`](docs/) | Architecture, parameters and on-chain evidence | Both |

## Quick start

```bash
npm install ethers
node frontend/params.js        # prints instCode, institution name, program
npx serve .                    # run from the repository root
```

Then open `http://localhost:3000/frontend/institution.html` and `http://localhost:3000/frontend/verifier.html` with MetaMask on Sepolia. Full steps: [`frontend/README.md`](frontend/README.md). Contract build, tests and deploy: [`contracts/README.md`](contracts/README.md).

## Features

- Salted hashing (instCode) + ECDSA signature, checked both in the browser and in the contract
- Access control: only the institution wallet can issue or revoke ("Only institution")
- Revocation with full history (events `CredentialIssued`, `CredentialRevoked`)
- ⭐ **Bonus — verification fee:** `verifyWithFee` (payable, `Fee too low` check), fees held in the contract, `withdrawFees()` by the institution (pull pattern, checks-effects-interactions)
- ⭐ **Bonus — QR code:** the institution page makes a QR code per credential; the verifier page scans it with the camera or reads an uploaded image, fills the form and runs the verification

## Security notes

- Only hashes and signatures go on-chain. All sample data is fictional.
- Only testnet wallets are used. No private keys, seed phrases or `.env` files are committed.
- Known limit: instCode is public and GPA/dates have few values, so a person who knows a student's name and ID could guess the rest. A secret per-credential salt would fix this.
