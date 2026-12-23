// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title CommitmentHashVerifier
 * @notice Minimal test helper to verify client-side commitment hashes match
 *         Solidity keccak256(abi.encodePacked(uint256, string, address)) byte-for-byte.
 */
contract CommitmentHashVerifier {
    function computeCommitment(
        uint256 bidAmountWei,
        string calldata secret,
        address bidder
    ) external pure returns (bytes32) {
        return keccak256(abi.encodePacked(bidAmountWei, secret, bidder));
    }
}
