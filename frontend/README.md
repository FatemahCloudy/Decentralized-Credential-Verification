# Frontend: Decentralized Credential Verification

A plain HTML/JavaScript interface (ethers.js v6 + MetaMask) for the `CredentialRegistry` contract on Sepolia.

| Page | Purpose |
|---|---|
| `institution.html` | Connect the institution wallet, hash and sign credential data, issue and revoke credentials |
| `verifier.html` | Enter a credential ID and the presented data, see authenticity, status, issuer, signature check and history |

## Files

| File | Role |
|---|---|
| `app.js` | Shared helpers and the `CONFIG` block (contract address, ABI path, explorer link) |
| `credential.js` | Normalization, salted keccak256 hashing, signing and signer recovery. Contains `INST_CODE` |
| `params.js` | Prints the group's derived parameters (instCode, institution name, program) |
| `test-credential.js` | Console test of the hashing module |
| `style.css` | Styling |

## Prerequisites

- A browser with the **MetaMask** extension
- **Node.js** LTS (only for `params.js`, `test-credential.js` and `npx serve`)
- Two MetaMask accounts on **Sepolia**: the **institution** (the contract deployer) and an **attacker** (any other account). Both need a little Sepolia ETH.

## Setup (one time)

1. From the repository root, install the dependency:
   ```bash
   npm install ethers
   ```
   On Windows PowerShell, if you see "running scripts is disabled", run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once, or use `npm.cmd` or Command Prompt.
2. Generate the group parameters and note the instCode:
   ```bash
   node frontend/params.js
   ```
   It must match the institution code the contract was deployed with.
3. Edit `frontend/credential.js` and set:
   ```js
   const INST_CODE = "<your instCode>";
   ```
4. Edit the `CONFIG` block at the top of `frontend/app.js`:
   ```js
   CONTRACT_ADDRESS: "<deployed Sepolia address>",
   ABI_URL: "../contracts/abi.json",
   ```
   The ABI is read directly from `contracts/abi.json`, so no copy is needed.

## Run

Start a local server from the **repository root** (not from inside `frontend/`, otherwise the ABI path cannot be reached):

```bash
npx serve .
```

Open the address it prints (usually port 3000):

- Institution page: `http://localhost:3000/frontend/institution.html`
- Verifier page: `http://localhost:3000/frontend/verifier.html`

Do not open the HTML files by double-clicking them (`file://`); MetaMask and `fetch` will not work.

## Usage

**Issue a credential (institution account selected in MetaMask, Sepolia network)**
1. Click **Connect wallet**.
2. Enter a new Credential ID, a holder address, and the student details (date as `YYYY-MM-DD`, GPA 0-4).
3. Click **Compute hash** to preview the canonical string and hash. It must start with the instCode.
4. Click **Sign and issue**, then approve the signature and the transaction in MetaMask.
5. The page shows the transaction link on Sepolia Etherscan.

**Revoke:** enter the Credential ID in the revoke box and click **Revoke**.

**Verify:** open the verifier page, enter the ID and the exact data presented by the holder, and click Verify. A changed character (for example GPA 3.45 vs 3.46) gives a different hash and the check fails. An unknown ID also fails.

**Unauthorized test:** switch MetaMask to the attacker account and try to issue or revoke. The contract should reject the transaction.

## Test the hashing without a browser

```bash
node frontend/test-credential.js
```

It prints the canonical string and hash, shows that extra whitespace and capitalization give the same hash, and that a changed GPA gives a different one.

## Troubleshooting

| Problem | Likely cause and fix |
|---|---|
| `ethers is not defined` | The CDN script did not load. Check your connection. |
| `MetaMask not found` | Extension missing or disabled, or the page is opened as `file://`. |
| ABI fetch fails (404) | The server was not started from the repository root, or `ABI_URL` is wrong. |
| "could not coalesce error" | The real reason is nested inside it. Open the browser Console (F12) and expand the error. Usual causes: wrong account (not the institution), duplicate credential ID, wrong network, not enough Sepolia ETH, or a placeholder contract address. |
| "Unknown parameter ... Map it in buildArgs()" | A contract parameter name is not recognized. Add a mapping in `buildArgs()` in `app.js`. |
| Hash differs between issue and verify | Different data or formatting. Check date format, GPA decimals and spelling. |

## Security notes

- Never commit private keys or seed phrases. Only testnet wallets are used.
- Only hashes and signatures are sent on-chain. Use fictional student data.
