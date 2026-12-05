// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title  CredentialRegistry — ICS 440 Group 08
/// @notice Stores a salted hash + institution signature for each academic credential.
///         Raw student data never goes on-chain.
contract CredentialRegistry {
    // ---------------------------------------------------------------
    // Types and storage
    // ---------------------------------------------------------------
    enum Status { None, Active, Revoked }   // None = ID never issued

    struct Credential {
        bytes32 credentialHash;  // keccak256(abi.encode(instCode, name, studentID, program, gradDate, gpa))
        bytes   signature;       // institution's ECDSA signature over credentialHash (MetaMask signMessage)
        address issuer;          // institution wallet that issued it
        address holder;          // credential holder's wallet
        uint256 issueDate;       // block timestamp at issue
        uint256 revokeDate;      // block timestamp at revoke (0 = never revoked)
        Status  status;
    }

    address public immutable institution;   // the only wallet allowed to issue / revoke
    string  public institutionName;         // "KFUPM-" + instCode
    string  public instCode;                // group code (salt), e.g. "abbdadfb"
    uint256 public verificationFee;         // bonus: fee in wei for verifyWithFee
    uint256 public collectedFees;           // bonus: fees waiting to be withdrawn (pull pattern)

    mapping(string => Credential) private credentials;

    // ---------------------------------------------------------------
    // Events (instCode is included so it is visible in every transaction log)
    // ---------------------------------------------------------------
    event CredentialIssued(string credentialID, address indexed holder, bytes32 credentialHash, string instCode);
    event CredentialRevoked(string credentialID, uint256 revokeDate, string instCode);
    event FeePaid(address indexed verifier, string credentialID, uint256 amount);
    event CredentialVerified(string credentialID, address indexed verifier, bool exists, bool isActive, bool hashMatches);
    event FeesWithdrawn(address indexed to, uint256 amount);
    event VerificationFeeChanged(uint256 newFee);

    // ---------------------------------------------------------------
    // Access control
    // ---------------------------------------------------------------
    modifier onlyInstitution() {
        require(msg.sender == institution, "Only institution");
        _;
    }

    /// @param _instCode         first 8 hex chars of keccak256(sorted IDs), e.g. "abbdadfb"
    /// @param _institutionName  must be "KFUPM-" + _instCode
    /// @param _verificationFee  fee in wei for the bonus verifyWithFee (e.g. 100000000000000 = 0.0001 ETH)
    constructor(string memory _instCode, string memory _institutionName, uint256 _verificationFee) {
        require(bytes(_instCode).length == 8, "instCode must be 8 hex chars");
        require(
            keccak256(bytes(_institutionName)) == keccak256(abi.encodePacked("KFUPM-", _instCode)),
            "Name must be KFUPM- + instCode"
        );
        institution = msg.sender;
        instCode = _instCode;
        institutionName = _institutionName;
        verificationFee = _verificationFee;
    }

    // ---------------------------------------------------------------
    // Institution-only functions
    // ---------------------------------------------------------------

    /// @notice Record a new credential. The signature must come from the institution wallet.
    function issueCredential(
        string calldata credentialID,
        bytes32 credentialHash,
        address holder,
        bytes calldata signature
    ) external onlyInstitution {
        require(bytes(credentialID).length > 0, "Empty ID");
        require(credentials[credentialID].status == Status.None, "ID exists");
        require(credentialHash != bytes32(0), "Empty hash");
        require(holder != address(0), "Invalid holder");
        require(recoverSigner(credentialHash, signature) == institution, "Invalid signature");

        credentials[credentialID] = Credential({
            credentialHash: credentialHash,
            signature: signature,
            issuer: msg.sender,
            holder: holder,
            issueDate: block.timestamp,
            revokeDate: 0,
            status: Status.Active
        });

        emit CredentialIssued(credentialID, holder, credentialHash, instCode);
    }

    /// @notice Mark a credential as revoked. The record stays on-chain (history is kept).
    function revokeCredential(string calldata credentialID) external onlyInstitution {
        Credential storage c = credentials[credentialID];
        require(c.status != Status.None, "Not found");
        require(c.status == Status.Active, "Already revoked");

        c.status = Status.Revoked;
        c.revokeDate = block.timestamp;

        emit CredentialRevoked(credentialID, block.timestamp, instCode);
    }

    /// @notice Bonus: change the verification fee.
    function setVerificationFee(uint256 newFee) external onlyInstitution {
        verificationFee = newFee;
        emit VerificationFeeChanged(newFee);
    }

    // ---------------------------------------------------------------
    // Public functions (anyone can call)
    // ---------------------------------------------------------------

    /// @notice Free check. An unknown ID returns (false, false, false) instead of reverting.
    function verifyCredential(string calldata credentialID, bytes32 presentedHash)
        public
        view
        returns (bool exists, bool isActive, bool hashMatches)
    {
        Credential storage c = credentials[credentialID];
        exists = c.status != Status.None;
        isActive = c.status == Status.Active;
        hashMatches = exists && c.credentialHash == presentedHash;
    }

    /// @notice Bonus: same check, but the verifier pays a fee.
    ///         The fee stays in the contract (pull pattern); the institution withdraws it later.
    ///         No ETH is sent out here, so there is no external call and no reentrancy risk.
    function verifyWithFee(string calldata credentialID, bytes32 presentedHash)
        external
        payable
        returns (bool exists, bool isActive, bool hashMatches)
    {
        require(msg.value >= verificationFee, "Fee too low");   // checks
        collectedFees += msg.value;                             // effects
        (exists, isActive, hashMatches) = verifyCredential(credentialID, presentedHash);
        emit FeePaid(msg.sender, credentialID, msg.value);
        emit CredentialVerified(credentialID, msg.sender, exists, isActive, hashMatches);
    }

    /// @notice Bonus: the institution withdraws all collected fees (checks-effects-interactions).
    function withdrawFees() external onlyInstitution {
        uint256 amount = collectedFees;
        require(amount > 0, "No fees");                         // checks
        collectedFees = 0;                                      // effects (before sending)
        (bool sent, ) = payable(institution).call{value: amount}("");   // interaction (last)
        require(sent, "Withdraw failed");
        emit FeesWithdrawn(institution, amount);
    }

    /// @notice Full record (metadata). Reverts with "Not found" for an unknown ID.
    function getCredentialDetails(string calldata credentialID)
        external
        view
        returns (
            bytes32 credentialHash,
            address issuer,
            address holder,
            uint256 issueDate,
            uint256 revokeDate,
            string memory status,
            bytes memory signature
        )
    {
        Credential storage c = credentials[credentialID];
        require(c.status != Status.None, "Not found");
        status = c.status == Status.Active ? "Active" : "Revoked";
        return (c.credentialHash, c.issuer, c.holder, c.issueDate, c.revokeDate, status, c.signature);
    }

    /// @notice Helper for testing in Remix: the same salted hash that credential.js makes.
    ///         It is a view call (runs locally, no transaction), so the raw data is NOT stored on-chain.
    ///         Pass gpa with 2 decimals ("3.80") and gradDate as YYYY-MM-DD, like credential.js does.
    function computeCredentialHash(
        string calldata name,
        string calldata studentID,
        string calldata program,
        string calldata gradDate,
        string calldata gpa
    ) external view returns (bytes32) {
        return keccak256(abi.encode(instCode, name, studentID, program, gradDate, gpa));
    }

    /// @notice True if `signature` over `credentialHash` was made by the institution wallet.
    function isSignedByInstitution(bytes32 credentialHash, bytes calldata signature) external view returns (bool) {
        return recoverSigner(credentialHash, signature) == institution;
    }

    /// @notice Recover the wallet that signed `credentialHash` with MetaMask personal_sign (EIP-191).
    ///         Returns address(0) for a malformed signature.
    function recoverSigner(bytes32 credentialHash, bytes memory signature) public pure returns (address) {
        if (signature.length != 65) return address(0);

        bytes32 r;
        bytes32 s;
        uint8 v;
        assembly {
            r := mload(add(signature, 32))
            s := mload(add(signature, 64))
            v := byte(0, mload(add(signature, 96)))
        }
        if (v < 27) v += 27;
        if (v != 27 && v != 28) return address(0);
        // Reject "high-s" signatures (signature malleability, EIP-2)
        if (uint256(s) > 0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0) return address(0);

        // MetaMask signs: keccak256("\x19Ethereum Signed Message:\n32" + hash)
        bytes32 ethSignedHash = keccak256(abi.encodePacked("\x19Ethereum Signed Message:\n32", credentialHash));
        return ecrecover(ethSignedHash, v, r, s);
    }
}
