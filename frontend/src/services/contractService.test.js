import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ethers } from "ethers";
import {
  computeBidCommitment,
  parseWeiAmount,
  validateBidAmount,
  validateDepositAmount,
  validateSecretPassphrase,
} from "./contractService.js";

const BIDDER = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";
const BIDDER_LOWER = BIDDER.toLowerCase();
const OTHER_BIDDER = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC";

describe("parseWeiAmount", () => {
  it("accepts bigint, decimal integer strings, and safe integer numbers", () => {
    assert.equal(parseWeiAmount(0n), 0n);
    assert.equal(parseWeiAmount(1000n), 1000n);
    assert.equal(parseWeiAmount("123456789012345678901234567890"), 123456789012345678901234567890n);
    assert.equal(parseWeiAmount("  42  "), 42n);
    assert.equal(parseWeiAmount(500), 500n);
  });

  it("rejects negative, fractional, unsafe, empty, and overflow values", () => {
    assert.throws(() => parseWeiAmount(-1n), /cannot be negative/);
    assert.throws(() => parseWeiAmount("-1"), /non-negative integer/);
    assert.throws(() => parseWeiAmount("1.5"), /non-negative integer/);
    assert.throws(() => parseWeiAmount(""), /non-negative integer/);
    assert.throws(() => parseWeiAmount("abc"), /non-negative integer/);
    assert.throws(() => parseWeiAmount(1.5), /safe integer/);
    assert.throws(() => parseWeiAmount(Number.MAX_SAFE_INTEGER + 1), /safe integer/);
    assert.throws(() => parseWeiAmount(NaN), /safe integer/);
    assert.throws(() => parseWeiAmount(Infinity), /safe integer/);
    assert.throws(() => parseWeiAmount(null), /must be a bigint/);
    assert.throws(() => parseWeiAmount(undefined), /must be a bigint/);
    assert.throws(() => parseWeiAmount(ethers.MaxUint256 + 1n), /exceeds uint256 maximum/);
  });
});

describe("validateSecretPassphrase", () => {
  it("accepts non-empty passphrases", () => {
    assert.deepEqual(validateSecretPassphrase("my-secret-123"), { valid: true });
    assert.deepEqual(validateSecretPassphrase("  padded  "), { valid: true });
  });

  it("rejects empty, whitespace-only, and non-string values", () => {
    assert.equal(validateSecretPassphrase("").valid, false);
    assert.equal(validateSecretPassphrase("   \t\n").valid, false);
    assert.equal(validateSecretPassphrase(null).valid, false);
    assert.equal(validateSecretPassphrase(12345).valid, false);
  });
});

describe("validateBidAmount", () => {
  const startPrice = ethers.parseEther("2.0");

  it("accepts bids equal to or greater than starting price", () => {
    const eq = validateBidAmount(startPrice, startPrice);
    assert.equal(eq.valid, true);
    assert.equal(eq.bidWei, startPrice);

    const gt = validateBidAmount(ethers.parseEther("2.5"), startPrice);
    assert.equal(gt.valid, true);
    assert.equal(gt.bidWei, ethers.parseEther("2.5"));
  });

  it("handles 1-wei precision differences above MAX_SAFE_INTEGER", () => {
    const start = 1000000000000000001n;
    assert.equal(validateBidAmount("1000000000000000000", start).valid, false);
    assert.equal(validateBidAmount("1000000000000000001", start).valid, true);
  });

  it("rejects bids below starting price or invalid inputs", () => {
    const lt = validateBidAmount(ethers.parseEther("1.999999999999999999"), startPrice);
    assert.equal(lt.valid, false);
    assert.match(lt.error, /starting price/i);

    assert.equal(validateBidAmount("not-a-number", startPrice).valid, false);
    assert.equal(validateBidAmount(startPrice, -1n).valid, false);
  });
});

describe("validateDepositAmount", () => {
  const minDeposit = ethers.parseEther("0.5");

  it("accepts deposits equal to or greater than minimum deposit", () => {
    assert.equal(validateDepositAmount(minDeposit, minDeposit).valid, true);
    assert.equal(validateDepositAmount(ethers.parseEther("1.0"), minDeposit).valid, true);
  });

  it("rejects deposits below minimum deposit or invalid inputs", () => {
    const lt = validateDepositAmount(ethers.parseEther("0.49"), minDeposit);
    assert.equal(lt.valid, false);
    assert.match(lt.error, /minimum deposit/i);

    assert.equal(validateDepositAmount(0.5, minDeposit).valid, false);
    assert.equal(validateDepositAmount(minDeposit, "invalid").valid, false);
  });
});

describe("computeBidCommitment", () => {
  it("produces deterministic bytes32 hashes for identical inputs", () => {
    const bidWei = ethers.parseEther("2.4");
    const h1 = computeBidCommitment(bidWei, "trustbid-secret", BIDDER);
    const h2 = computeBidCommitment(bidWei.toString(), "trustbid-secret", BIDDER_LOWER);

    assert.match(h1, /^0x[0-9a-f]{64}$/);
    assert.equal(h1, h2);
  });

  it("matches raw abi.encodePacked(uint256, string, address) byte-for-byte", () => {
    const bidWei = 123456789012345678901234567890n;
    const secret = "alpha-beta-γ-42";
    const packed = ethers.concat([
      ethers.zeroPadValue(ethers.toBeHex(bidWei), 32),
      ethers.toUtf8Bytes(secret),
      ethers.getBytes(BIDDER),
    ]);
    const expected = ethers.keccak256(packed);
    const actual = computeBidCommitment(bidWei, secret, BIDDER);

    assert.equal(actual, expected);
  });

  it("preserves full uint256 Wei precision without rounding", () => {
    const a = computeBidCommitment("1000000000000000000", "same", BIDDER);
    const b = computeBidCommitment("1000000000000000001", "same", BIDDER);
    assert.notEqual(a, b);

    const maxHash = computeBidCommitment(ethers.MaxUint256, "max-uint", BIDDER);
    assert.match(maxHash, /^0x[0-9a-f]{64}$/);
  });

  it("changes hash when any input changes", () => {
    const base = computeBidCommitment(ethers.parseEther("1.0"), "secret-A", BIDDER);
    assert.notEqual(base, computeBidCommitment(ethers.parseEther("2.0"), "secret-A", BIDDER));
    assert.notEqual(base, computeBidCommitment(ethers.parseEther("1.0"), "secret-B", BIDDER));
    assert.notEqual(base, computeBidCommitment(ethers.parseEther("1.0"), "secret-A", OTHER_BIDDER));
  });

  it("rejects invalid inputs", () => {
    assert.throws(() => computeBidCommitment(-1n, "secret", BIDDER));
    assert.throws(() => computeBidCommitment(1e20, "secret", BIDDER), /safe integer/);
    assert.throws(() => computeBidCommitment(100n, "", BIDDER), /empty/i);
    assert.throws(() => computeBidCommitment(100n, "   ", BIDDER), /empty/i);
    assert.throws(() => computeBidCommitment(100n, "secret", "0x1234"), /address/i);
  });
});
