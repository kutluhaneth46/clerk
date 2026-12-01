// SPDX-License-Identifier: MIT
pragma solidity 0.8.29;

/// @title ClerkLedger
/// @notice Public receipt book for the jobs my Clerk agent does. Every vendor
///         payment the agent makes is written here once, with the job it was
///         for, the amount, the payment reference and a hash of the report it
///         produced. The ledger also keeps its own daily budget per token, a
///         second line of defense next to the Altana session key cap.
/// @dev    The writer is the Altana smart agentic wallet. The agent reaches it
///         through a session key whose allowlist includes this contract.
contract ClerkLedger {
    struct Receipt {
        bytes32 vendor;
        address token;
        uint96 amount;
        uint40 recordedAt;
        bytes32 paymentRef;
        bytes32 reportHash;
    }

    address public owner;
    address public pendingOwner;
    address public writer;
    bool public paused;

    /// @notice Daily budget per token, in token units. Zero means the token is not allowed.
    mapping(address token => uint256) public dailyLimit;
    /// @notice Amount recorded per token per UTC day.
    mapping(address token => mapping(uint256 day => uint256)) public spentOn;

    mapping(bytes32 jobId => Receipt) private _receipts;
    mapping(bytes32 paymentRef => bytes32 jobId) public jobOfPayment;
    uint256 public receiptCount;

    event JobRecorded(
        bytes32 indexed jobId,
        bytes32 indexed vendor,
        address indexed token,
        uint256 amount,
        bytes32 paymentRef,
        bytes32 reportHash,
        uint256 spentToday
    );
    event WriterChanged(address indexed previous, address indexed next);
    event DailyLimitSet(address indexed token, uint256 limit);
    event Paused(address indexed by);
    event Unpaused(address indexed by);
    event OwnershipTransferStarted(address indexed previous, address indexed next);
    event OwnershipTransferred(address indexed previous, address indexed next);

    error NotOwner();
    error NotWriter();
    error IsPaused();
    error ZeroAddress();
    error ZeroId();
    error ZeroAmount();
    error AmountTooLarge();
    error TokenNotAllowed(address token);
    error JobAlreadyRecorded(bytes32 jobId);
    error PaymentAlreadyRecorded(bytes32 paymentRef, bytes32 jobId);
    error OverDailyLimit(address token, uint256 spent, uint256 amount, uint256 limit);

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor(address owner_, address writer_) {
        if (owner_ == address(0) || writer_ == address(0)) revert ZeroAddress();
        owner = owner_;
        writer = writer_;
        emit OwnershipTransferred(address(0), owner_);
        emit WriterChanged(address(0), writer_);
    }

    // ------------------------------------------------------------------ writer

    /// @notice Record one paid job. Each job id and each payment reference can be used once.
    function record(
        bytes32 jobId,
        bytes32 vendor,
        address token,
        uint256 amount,
        bytes32 paymentRef,
        bytes32 reportHash
    ) external {
        if (msg.sender != writer) revert NotWriter();
        if (paused) revert IsPaused();
        if (jobId == bytes32(0) || vendor == bytes32(0) || paymentRef == bytes32(0)) revert ZeroId();
        if (amount == 0) revert ZeroAmount();
        if (amount > type(uint96).max) revert AmountTooLarge();
        uint256 limit = dailyLimit[token];
        if (limit == 0) revert TokenNotAllowed(token);
        if (_receipts[jobId].recordedAt != 0) revert JobAlreadyRecorded(jobId);
        bytes32 prior = jobOfPayment[paymentRef];
        if (prior != bytes32(0)) revert PaymentAlreadyRecorded(paymentRef, prior);

        uint256 day = block.timestamp / 1 days;
        uint256 spent = spentOn[token][day];
        if (spent + amount > limit) revert OverDailyLimit(token, spent, amount, limit);
        spent += amount;
        spentOn[token][day] = spent;

        _receipts[jobId] = Receipt({
            vendor: vendor,
            token: token,
            amount: uint96(amount),
            recordedAt: uint40(block.timestamp),
            paymentRef: paymentRef,
            reportHash: reportHash
        });
        jobOfPayment[paymentRef] = jobId;
        unchecked {
            ++receiptCount;
        }
        emit JobRecorded(jobId, vendor, token, amount, paymentRef, reportHash, spent);
    }

    // ------------------------------------------------------------------- owner

    function setWriter(address next) external onlyOwner {
        if (next == address(0)) revert ZeroAddress();
        emit WriterChanged(writer, next);
        writer = next;
    }

    function setDailyLimit(address token, uint256 limit) external onlyOwner {
        dailyLimit[token] = limit;
        emit DailyLimitSet(token, limit);
    }

    function pause() external onlyOwner {
        paused = true;
        emit Paused(msg.sender);
    }

    function unpause() external onlyOwner {
        paused = false;
        emit Unpaused(msg.sender);
    }

    function transferOwnership(address next) external onlyOwner {
        pendingOwner = next;
        emit OwnershipTransferStarted(owner, next);
    }

    function acceptOwnership() external {
        if (msg.sender != pendingOwner) revert NotOwner();
        emit OwnershipTransferred(owner, msg.sender);
        owner = msg.sender;
        pendingOwner = address(0);
    }

    // ------------------------------------------------------------------- views

    function receiptOf(bytes32 jobId) external view returns (Receipt memory) {
        return _receipts[jobId];
    }

    function spentToday(address token) external view returns (uint256) {
        return spentOn[token][block.timestamp / 1 days];
    }

    function remainingToday(address token) external view returns (uint256) {
        uint256 limit = dailyLimit[token];
        uint256 spent = spentOn[token][block.timestamp / 1 days];
        return spent >= limit ? 0 : limit - spent;
    }
}
