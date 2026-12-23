import { ethers } from "ethers";

const ZERO_BIGINT = 0n;

/**
 * Parse a Wei amount into a bigint without floating-point precision loss.
 * Accepts a bigint, a base-10 non-negative integer string, or a safe non-negative integer number.
 *
 * @param {bigint | string | number} value
 * @param {string} [fieldName="Amount"]
 * @returns {bigint}
 */
export function parseWeiAmount(value, fieldName = "Amount") {
  let amount;

  if (typeof value === "bigint") {
    amount = value;
  } else if (typeof value === "string") {
    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) {
      throw new Error(`${fieldName} must be a non-negative integer value in Wei.`);
    }
    amount = BigInt(trimmed);
  } else if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) {
      throw new Error(
        `${fieldName} must be a safe integer in Wei; use a bigint or decimal string for large values.`
      );
    }
    amount = BigInt(value);
  } else {
    throw new Error(`${fieldName} must be a bigint, integer string, or safe integer number in Wei.`);
  }

  if (amount < ZERO_BIGINT) {
    throw new Error(`${fieldName} cannot be negative.`);
  }
  if (amount > ethers.MaxUint256) {
    throw new Error(`${fieldName} exceeds uint256 maximum.`);
  }

  return amount;
}

/**
 * Validate a secret passphrase for commit-reveal bidding.
 * Rejects non-strings and empty / whitespace-only strings.
 *
 * @param {string} secret
 * @returns {{ valid: boolean, error?: string }}
 */
export function validateSecretPassphrase(secret) {
  if (typeof secret !== "string") {
    return { valid: false, error: "Secret passphrase must be a string." };
  }
  if (secret.trim().length === 0) {
    return { valid: false, error: "Secret passphrase cannot be empty." };
  }
  return { valid: true };
}

/**
 * Validate that a bid amount in Wei is >= starting price in Wei.
 *
 * @param {bigint | string | number} bidAmountWei
 * @param {bigint | string | number} startingPriceWei
 * @returns {{ valid: boolean, error?: string, bidWei?: bigint, startingPriceWei?: bigint }}
 */
export function validateBidAmount(bidAmountWei, startingPriceWei) {
  try {
    const bidWei = parseWeiAmount(bidAmountWei, "Bid amount");
    const startWei = parseWeiAmount(startingPriceWei, "Starting price");

    if (bidWei < startWei) {
      return {
        valid: false,
        error: "Bid amount must be greater than or equal to the starting price.",
      };
    }

    return { valid: true, bidWei, startingPriceWei: startWei };
  } catch (err) {
    return { valid: false, error: err.message };
  }
}

/**
 * Validate that a deposit amount in Wei is >= minimum required deposit in Wei.
 *
 * @param {bigint | string | number} depositAmountWei
 * @param {bigint | string | number} minDepositWei
 * @returns {{ valid: boolean, error?: string, depositWei?: bigint, minDepositWei?: bigint }}
 */
export function validateDepositAmount(depositAmountWei, minDepositWei) {
  try {
    const depositWei = parseWeiAmount(depositAmountWei, "Deposit amount");
    const minWei = parseWeiAmount(minDepositWei, "Minimum deposit");

    if (depositWei < minWei) {
      return {
        valid: false,
        error: "Deposit amount must be greater than or equal to the minimum deposit.",
      };
    }

    return { valid: true, depositWei, minDepositWei: minWei };
  } catch (err) {
    return { valid: false, error: err.message };
  }
}

/**
 * Client-side deterministic commitment hash helper.
 * Matches Solidity: keccak256(abi.encodePacked(uint256 bidAmountWei, string secret, address bidderAddress))
 *
 * @param {bigint | string | number} bidAmountWei
 * @param {string} secret
 * @param {string} bidderAddress
 * @returns {string} 0x-prefixed 32-byte keccak256 commitment hash
 */
export function computeBidCommitment(bidAmountWei, secret, bidderAddress) {
  const normalizedBidWei = parseWeiAmount(bidAmountWei, "Bid amount");

  const secretCheck = validateSecretPassphrase(secret);
  if (!secretCheck.valid) {
    throw new Error(secretCheck.error);
  }

  if (typeof bidderAddress !== "string" || !ethers.isAddress(bidderAddress)) {
    throw new Error("Bidder address must be a valid Ethereum address.");
  }

  const normalizedAddress = ethers.getAddress(bidderAddress);

  return ethers.solidityPackedKeccak256(
    ["uint256", "string", "address"],
    [normalizedBidWei, secret, normalizedAddress]
  );
}
