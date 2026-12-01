// SPDX-License-Identifier: MIT
pragma solidity 0.8.29;

import {Test} from "forge-std/Test.sol";
import {ClerkLedger} from "../src/ClerkLedger.sol";

contract ClerkLedgerTest is Test {
    ClerkLedger ledger;
    address owner = makeAddr("owner");
    address writer = makeAddr("writer");
    address stranger = makeAddr("stranger");
    address usdt = makeAddr("usdt");
    uint256 constant LIMIT = 2_000_000; // 2 USDT with 6 decimals

    function setUp() public {
        vm.warp(1_796_000_000);
        ledger = new ClerkLedger(owner, writer);
        vm.prank(owner);
        ledger.setDailyLimit(usdt, LIMIT);
    }

    function _rec(bytes32 job, uint256 amount, bytes32 ref) internal {
        vm.prank(writer);
        ledger.record(job, "vendor", usdt, amount, ref, keccak256("report"));
    }

    function test_constructorRejectsZero() public {
        vm.expectRevert(ClerkLedger.ZeroAddress.selector);
        new ClerkLedger(address(0), writer);
        vm.expectRevert(ClerkLedger.ZeroAddress.selector);
        new ClerkLedger(owner, address(0));
    }

    function test_recordStoresReceipt() public {
        vm.expectEmit(true, true, true, true);
        emit ClerkLedger.JobRecorded("job1", "vendor", usdt, 10_000, "ref1", keccak256("report"), 10_000);
        _rec("job1", 10_000, "ref1");
        ClerkLedger.Receipt memory r = ledger.receiptOf("job1");
        assertEq(r.vendor, bytes32("vendor"));
        assertEq(r.token, usdt);
        assertEq(r.amount, 10_000);
        assertEq(r.recordedAt, block.timestamp);
        assertEq(r.paymentRef, bytes32("ref1"));
        assertEq(ledger.jobOfPayment("ref1"), bytes32("job1"));
        assertEq(ledger.receiptCount(), 1);
        assertEq(ledger.spentToday(usdt), 10_000);
        assertEq(ledger.remainingToday(usdt), LIMIT - 10_000);
    }

    function test_onlyWriter() public {
        vm.prank(stranger);
        vm.expectRevert(ClerkLedger.NotWriter.selector);
        ledger.record("job1", "vendor", usdt, 1, "ref1", 0);
    }

    function test_pausedRefuses() public {
        vm.prank(owner);
        ledger.pause();
        vm.prank(writer);
        vm.expectRevert(ClerkLedger.IsPaused.selector);
        ledger.record("job1", "vendor", usdt, 1, "ref1", 0);
        vm.prank(owner);
        ledger.unpause();
        _rec("job1", 1, "ref1");
    }

    function test_rejectsZeroFields() public {
        vm.startPrank(writer);
        vm.expectRevert(ClerkLedger.ZeroId.selector);
        ledger.record(0, "vendor", usdt, 1, "ref", 0);
        vm.expectRevert(ClerkLedger.ZeroId.selector);
        ledger.record("job", 0, usdt, 1, "ref", 0);
        vm.expectRevert(ClerkLedger.ZeroId.selector);
        ledger.record("job", "vendor", usdt, 1, 0, 0);
        vm.expectRevert(ClerkLedger.ZeroAmount.selector);
        ledger.record("job", "vendor", usdt, 0, "ref", 0);
        vm.expectRevert(ClerkLedger.AmountTooLarge.selector);
        ledger.record("job", "vendor", usdt, uint256(type(uint96).max) + 1, "ref", 0);
        vm.stopPrank();
    }

    function test_unknownTokenRefused() public {
        address other = makeAddr("other");
        vm.prank(writer);
        vm.expectRevert(abi.encodeWithSelector(ClerkLedger.TokenNotAllowed.selector, other));
        ledger.record("job", "vendor", other, 1, "ref", 0);
    }

    function test_jobOnce() public {
        _rec("job1", 1, "ref1");
        vm.prank(writer);
        vm.expectRevert(abi.encodeWithSelector(ClerkLedger.JobAlreadyRecorded.selector, bytes32("job1")));
        ledger.record("job1", "vendor", usdt, 1, "ref2", 0);
    }

    function test_paymentOnce() public {
        _rec("job1", 1, "ref1");
        vm.prank(writer);
        vm.expectRevert(
            abi.encodeWithSelector(ClerkLedger.PaymentAlreadyRecorded.selector, bytes32("ref1"), bytes32("job1"))
        );
        ledger.record("job2", "vendor", usdt, 1, "ref1", 0);
    }

    function test_dailyLimitAndRollover() public {
        _rec("job1", LIMIT - 1, "ref1");
        vm.prank(writer);
        vm.expectRevert(abi.encodeWithSelector(ClerkLedger.OverDailyLimit.selector, usdt, LIMIT - 1, 2, LIMIT));
        ledger.record("job2", "vendor", usdt, 2, "ref2", 0);
        _rec("job2", 1, "ref2");
        assertEq(ledger.remainingToday(usdt), 0);
        vm.warp(block.timestamp + 1 days);
        assertEq(ledger.spentToday(usdt), 0);
        _rec("job3", LIMIT, "ref3");
    }

    function test_ownerControls() public {
        vm.startPrank(stranger);
        vm.expectRevert(ClerkLedger.NotOwner.selector);
        ledger.setWriter(stranger);
        vm.expectRevert(ClerkLedger.NotOwner.selector);
        ledger.setDailyLimit(usdt, 1);
        vm.expectRevert(ClerkLedger.NotOwner.selector);
        ledger.pause();
        vm.expectRevert(ClerkLedger.NotOwner.selector);
        ledger.unpause();
        vm.expectRevert(ClerkLedger.NotOwner.selector);
        ledger.transferOwnership(stranger);
        vm.stopPrank();

        vm.startPrank(owner);
        vm.expectRevert(ClerkLedger.ZeroAddress.selector);
        ledger.setWriter(address(0));
        ledger.setWriter(stranger);
        vm.stopPrank();
        assertEq(ledger.writer(), stranger);
    }

    function test_twoStepOwnership() public {
        vm.prank(owner);
        ledger.transferOwnership(stranger);
        assertEq(ledger.owner(), owner);
        vm.prank(writer);
        vm.expectRevert(ClerkLedger.NotOwner.selector);
        ledger.acceptOwnership();
        vm.prank(stranger);
        ledger.acceptOwnership();
        assertEq(ledger.owner(), stranger);
        assertEq(ledger.pendingOwner(), address(0));
    }

    function testFuzz_neverOverLimit(uint96[8] memory amounts) public {
        uint256 total;
        for (uint256 i; i < amounts.length; ++i) {
            uint256 a = bound(amounts[i], 1, LIMIT);
            bytes32 job = keccak256(abi.encode("job", i));
            bytes32 ref = keccak256(abi.encode("ref", i));
            vm.prank(writer);
            if (total + a > LIMIT) {
                vm.expectRevert();
                ledger.record(job, "vendor", usdt, a, ref, 0);
            } else {
                ledger.record(job, "vendor", usdt, a, ref, 0);
                total += a;
            }
        }
        assertEq(ledger.spentToday(usdt), total);
        assertLe(total, LIMIT);
    }
}

contract Handler is Test {
    ClerkLedger public ledger;
    address public writer;
    address public token;
    uint256 public nonce;
    mapping(uint256 => uint256) public ghostSpent;

    constructor(ClerkLedger l, address w, address t) {
        ledger = l;
        writer = w;
        token = t;
    }

    function record(uint256 amount) external {
        uint256 day = block.timestamp / 1 days;
        uint256 remaining = ledger.remainingToday(token);
        if (remaining == 0) return;
        amount = bound(amount, 1, remaining);
        ++nonce;
        vm.prank(writer);
        ledger.record(keccak256(abi.encode("j", nonce)), "v", token, amount, keccak256(abi.encode("r", nonce)), 0);
        ghostSpent[day] += amount;
    }

    function warp(uint256 secs) external {
        vm.warp(block.timestamp + bound(secs, 1, 2 days));
    }
}

contract ClerkLedgerInvariant is Test {
    ClerkLedger ledger;
    Handler handler;
    address usdt = makeAddr("usdt");

    function setUp() public {
        vm.warp(1_796_000_000);
        address owner = makeAddr("owner");
        address writer = makeAddr("writer");
        ledger = new ClerkLedger(owner, writer);
        vm.prank(owner);
        ledger.setDailyLimit(usdt, 2_000_000);
        handler = new Handler(ledger, writer, usdt);
        targetContract(address(handler));
    }

    function invariant_spentNeverAboveLimit() public view {
        assertLe(ledger.spentToday(usdt), ledger.dailyLimit(usdt));
    }

    function invariant_ledgerMatchesGhost() public view {
        uint256 day = block.timestamp / 1 days;
        assertEq(ledger.spentOn(usdt, day), handler.ghostSpent(day));
    }

    function invariant_countMatchesNonce() public view {
        assertEq(ledger.receiptCount(), handler.nonce());
    }
}
