# Architecture — Group 08

## Roles

| Role | What it does | Wallet needed |
| --- | --- | --- |
| **Institution** | Hashes and signs credential data, issues and revokes credentials, sets the fee, withdraws fees | Yes — the institution wallet only |
| **Credential holder** | Receives the credential ID (and QR code) and shares it with the data | No |
| **Verifier** | Checks a credential (free, or paid with `verifyWithFee`) | Only for the paid check |

## Data flow

```mermaid
flowchart LR
    I["Institution<br/>(MetaMask)"] -->|"1. normalise + keccak256(abi.encode(...))<br/>2. personal_sign"| F["Frontend<br/>(ethers.js)"]
    F -->|"3. issueCredential(id, hash, holder, sig)<br/>revokeCredential(id)"| C["CredentialRegistry<br/>(Sepolia)"]
    I -. "credential ID + data / QR code" .-> H["Credential holder"]
    H -. "shows ID + data / QR code" .-> V["Verifier"]
    V -->|"verifyCredential(id, hash)<br/>verifyWithFee(id, hash)"| C
    C -->|"events"| E["Etherscan<br/>(public audit trail)"]
```

## On-chain vs off-chain

| On-chain (contract storage) | Off-chain (never on the blockchain) |
| --- | --- |
| Credential ID, salted hash, institution signature | Student name, student ID, GPA, graduation date |
| Issuer and holder addresses | The hashing and signing (in the browser) |
| Issue date, revoke date, status (Active / Revoked) | The QR code image |
| Collected fees | |

## Group parameters

```javascript
const ids = ["202247320", "202272760"].sort().join("");                 // "202247320202272760"
const instCode = ethers.keccak256(ethers.toUtf8Bytes(ids)).slice(2, 10); // "abbdadfb"
// institution name = "KFUPM-abbdadfb", program = 8 mod 5 = 3 → Software Engineering
```

## On-chain evidence (Sepolia)

| Action | Transaction |
| --- | --- |
| Deploy | [`0xb4f4bad8…f729bb`](https://sepolia.etherscan.io/tx/0xb4f4bad87ff7ae98ab6310491d1e517942d89d6ce54d35ec7c57b84574f729bb) |
| Issue `CRED-08-T01` | [`0xaef7a160…6bceab`](https://sepolia.etherscan.io/tx/0xaef7a160b0d239262afac45aba35fe4da7dc8c3d52bb0a9e57702285616bceab) |
| Revoke `CRED-08-T01` | [`0x7b3e7ea2…fbfbd86`](https://sepolia.etherscan.io/tx/0x7b3e7ea2c3a45f91ba92885c16793fbf68fd7fefbe25a3e374b5d9372fbfbd86) |
| Pay verification fee | [`0x2f3af427…a088c091`](https://sepolia.etherscan.io/tx/0x2f3af42781ba78eaa4f06f18a3c6e14cb241d9b396c41b61e24c64baa088c091) |
| Withdraw fees | [`0xf2b7fe75…c1df29f5`](https://sepolia.etherscan.io/tx/0xf2b7fe75ed2aafbabcf015a97414103c66b1d052fa3ac3f0b4f31428c1df29f5) |

## QR code (bonus)

The QR code holds a link to `verifier.html` with the credential ID and the presented data in the URL fragment (`#qr&id=…&name=…`). The fragment is never sent to a web server. The verifier page reads the QR code (camera or uploaded image), fills the form, and runs the same hash + signature check as a manual verification. The QR code carries the same data the holder would show anyway; only the hash is on-chain.
