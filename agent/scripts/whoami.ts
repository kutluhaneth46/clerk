// Read only. Prints the public addresses and their Celo mainnet balances. Never prints a key and never sends anything.
import { erc20Abi, formatEther, formatUnits } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { ATTRIBUTION_TAG, CELO_TOKENS, KEY_FILES, WALLETS } from "../src/config.js";
import { loadKey } from "../src/keys.js";
import { createClerkPublicClient } from "../src/wallet.js";

const admin = privateKeyToAccount(loadKey(KEY_FILES.admin)).address;
const session = privateKeyToAccount(loadKey(KEY_FILES.session)).address;
if (admin !== WALLETS.agentWallet || session !== WALLETS.sessionKey) {
  throw new Error("key files do not match the public addresses in config.ts");
}
const pc = createClerkPublicClient("celo");
const [celo, usdt] = await Promise.all([
  pc.getBalance({ address: admin }),
  pc.readContract({ address: CELO_TOKENS.USDT, abi: erc20Abi, functionName: "balanceOf", args: [admin] }),
]);
console.log(`attribution tag   ${ATTRIBUTION_TAG}`);
console.log(`agent wallet      ${admin}  (Altana, EIP-7702)`);
console.log(`session key       ${session}  (holds no funds)`);
console.log(`CELO              ${formatEther(celo)}`);
console.log(`USDT              ${formatUnits(usdt, 6)}`);
