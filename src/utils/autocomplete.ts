import { VFileSystem } from '../types';
import { INITIAL_PACKAGES } from './shell';
import { BUNDLE_ALIASES } from './bundles';
import { getNode, resolveAbsolutePath } from './fs';
import { collectUserSnippets, getConfiguredSnippetFiles } from './snippets';

export type SuggestionCategory =
  | 'snippet'
  | 'apk-installed'
  | 'linux-cmd'
  | 'apk-action'
  | 'apk-available'
  | 'flag'
  | 'path';

export interface CommandSuggestion {
  id: string;
  /** Full command line string to place into the terminal input */
  insertText: string;
  /** Primary label displayed in the suggestion row (e.g. "neofetch", "/etc/apk/") */
  displayLabel: string;
  /** Optional usage synopsis shown beside the label */
  syntaxHint?: string;
  category: SuggestionCategory;
  /** Short badge label (e.g. "apk", "linux", "dir", "file", "pkg") */
  sourceBadge: string;
  /** Optional version or extra detail (e.g. "7.1.0-r1", "bundle", "2.4 KB") */
  metaBadge?: string;
  description: string;
  /** Whether applying this suggestion should trail with a space for an argument */
  expectsArgument?: boolean;
  /** Whether clicking/running directly without additional args makes sense */
  canRunDirectly?: boolean;
  /** Substring inside displayLabel matched by user input, for highlight rendering */
  matchQuery: string;
}

export interface AutocompleteResult {
  suggestions: CommandSuggestion[];
  contextLabel: string;
  mode: 'command' | 'apk-action' | 'apk-add' | 'apk-del' | 'path' | 'subcommand';
}

interface LinuxCommandMeta {
  name: string;
  syntax?: string;
  description: string;
  expectsArgument?: boolean;
  canRunDirectly?: boolean;
}

export const COMMON_LINUX_COMMANDS: LinuxCommandMeta[] = [
  { name: 'ls', syntax: '[flags] [path]', description: 'List directory contents (-la, -l, -a)', expectsArgument: false, canRunDirectly: true },
  { name: 'll', syntax: '[path]', description: 'Long directory listing including hidden files', expectsArgument: false, canRunDirectly: true },
  { name: 'cd', syntax: '<dir>', description: 'Change working directory (supports ~, .., /)', expectsArgument: true, canRunDirectly: false },
  { name: 'pwd', description: 'Print current working directory path', expectsArgument: false, canRunDirectly: true },
  { name: 'cat', syntax: '<file...>', description: 'Concatenate and print file contents', expectsArgument: true, canRunDirectly: false },
  { name: 'touch', syntax: '<file...>', description: 'Create empty file or update timestamp', expectsArgument: true, canRunDirectly: false },
  { name: 'mkdir', syntax: '[-p] <dir...>', description: 'Create directory (-p creates parents)', expectsArgument: true, canRunDirectly: false },
  { name: 'rm', syntax: '[-rf] <target>', description: 'Remove files or directories', expectsArgument: true, canRunDirectly: false },
  { name: 'echo', syntax: '<text> [> file]', description: 'Print text or write output with > / >>', expectsArgument: true, canRunDirectly: false },
  { name: 'clear', description: 'Clear terminal output scrollback buffer', expectsArgument: false, canRunDirectly: true },
  { name: 'uname', syntax: '[-a]', description: 'Print kernel and machine architecture info', expectsArgument: false, canRunDirectly: true },
  { name: 'whoami', description: 'Print active effective user name', expectsArgument: false, canRunDirectly: true },
  { name: 'uptime', description: 'Display emulator uptime and system load', expectsArgument: false, canRunDirectly: true },
  { name: 'free', description: 'Display allocated and free virtual memory', expectsArgument: false, canRunDirectly: true },
  { name: 'ps', syntax: '[aux]', description: 'Report snapshot of active processes', expectsArgument: false, canRunDirectly: true },
  { name: 'kill', syntax: '[-9] <pid>', description: 'Send terminate signal to process by PID', expectsArgument: true, canRunDirectly: false },
  { name: 'pkill', syntax: '[-f] <pattern>', description: 'Terminate running processes matching pattern', expectsArgument: true, canRunDirectly: false },
  { name: 'df', description: 'Report virtual filesystem disk space usage', expectsArgument: false, canRunDirectly: true },
  { name: 'mount', description: 'List mounted virtual filesystems', expectsArgument: false, canRunDirectly: true },
  { name: 'ping', syntax: '<host>', description: 'Send ICMP echo probe to network host', expectsArgument: true, canRunDirectly: false },
  { name: 'curl', syntax: '[-I] <url>', description: 'Transfer data or headers from a URL', expectsArgument: true, canRunDirectly: false },
  { name: 'apk', syntax: '<update|upgrade|add|del|info>', description: 'Alpine Linux package manager', expectsArgument: true, canRunDirectly: false },
  { name: 'nano', syntax: '[file]', description: 'Launch inline GNU nano text editor', expectsArgument: true, canRunDirectly: true },
  { name: 'vi', syntax: '[file]', description: 'Open file in iSH terminal text editor', expectsArgument: true, canRunDirectly: true },
  { name: 'node', description: 'Launch interactive JavaScript V8 REPL', expectsArgument: false, canRunDirectly: true },
  { name: 'js', description: 'Alias for interactive JavaScript REPL', expectsArgument: false, canRunDirectly: true },
  { name: 'grep', syntax: '<pattern>', description: 'Filter piped lines matching a pattern', expectsArgument: true, canRunDirectly: false },
  { name: 'import', syntax: '[files|paste|url]', description: 'Open Quick File Import Hub targeting cwd', expectsArgument: false, canRunDirectly: true },
  { name: 'upload', syntax: '[files|paste|url]', description: 'Alias for import modal targeting cwd', expectsArgument: false, canRunDirectly: true },
  { name: 'alias', syntax: '[name="cmd"]', description: 'List or save persistent bash aliases in ~/.ish_snippets', expectsArgument: false, canRunDirectly: true },
  { name: 'unalias', syntax: '<name>', description: 'Remove an alias or macro from snippet files', expectsArgument: true, canRunDirectly: false },
  { name: 'snippets', syntax: '[list|edit|files]', description: 'List, inspect, or edit active User Snippets', expectsArgument: false, canRunDirectly: true },
  { name: 'source', syntax: '<~/.zshrc|file>', description: 'Parse and execute shell configuration file (e.g. ~/.zshrc)', expectsArgument: true, canRunDirectly: false },
  { name: 'export', syntax: '[VAR=value]', description: 'Print or set shell environment variables', expectsArgument: false, canRunDirectly: true },
  { name: 'env', description: 'Print all active shell environment variables', expectsArgument: false, canRunDirectly: true },
  { name: 'unset', syntax: '<VAR>', description: 'Remove an exported environment variable', expectsArgument: true, canRunDirectly: false },
  { name: 'setopt', syntax: '[option]', description: 'Inspect or enable zsh shell options', expectsArgument: false, canRunDirectly: true },
  { name: 'wallet', syntax: '<status|connect|balance|portfolio|tokens|inspect|tx|block|gas|sign|transfer|rpc|seeds>', description: 'Interact with MetaMask / Web3 wallet, multi-chain portfolio & on-chain forensics', expectsArgument: true, canRunDirectly: true },
  { name: 'metamask', syntax: '<status|connect|balance|portfolio|tokens|tx|block|gas|sign|transfer|rpc>', description: 'MetaMask Web3 CLI alias for balance, multi-chain research, signing & transfers', expectsArgument: true, canRunDirectly: true },
  { name: 'crypto', syntax: '<market|gas|mempool|chains|ens|token|allowance|hash|hmac|base64|base58|jwt|rand|keypair|derive|verify|encode|rlp|create|create2|namehash>', description: 'Full crypto workbench: live markets, BTC/EVM/SOL, hashing, encoding, keys, signatures & ABI tools', expectsArgument: true, canRunDirectly: true },
  { name: 'cast', syntax: '<block-number|gas-price|balance|nonce|code|call|tx|block|sig|4byte|keccak|from-wei>', description: 'Foundry-compatible EVM Web3 Swiss-army CLI for RPC calls, ABI & Wei math', expectsArgument: true, canRunDirectly: true },
  { name: 'help', description: 'List available built-in shell & apk commands', expectsArgument: false, canRunDirectly: true }
];

const PACKAGE_SYNTAX_HINTS: Record<string, { syntax?: string; expectsArgument?: boolean; canRunDirectly?: boolean }> = {
  curl: { syntax: '[-I] <url>', expectsArgument: true, canRunDirectly: false },
  neofetch: { expectsArgument: false, canRunDirectly: true },
  htop: { expectsArgument: false, canRunDirectly: true },
  python3: { syntax: '[-c "code"]', expectsArgument: false, canRunDirectly: true },
  python: { syntax: '[-c "code"]', expectsArgument: false, canRunDirectly: true },
  fortune: { expectsArgument: false, canRunDirectly: true },
  figlet: { syntax: '<text>', expectsArgument: true, canRunDirectly: false },
  nmap: { syntax: '[-sV] <host>', expectsArgument: true, canRunDirectly: true },
  tcpdump: { syntax: '[-i eth0]', expectsArgument: false, canRunDirectly: true },
  tshark: { syntax: '[-i eth0] [-c count]', expectsArgument: false, canRunDirectly: true },
  'wireshark-cli': { syntax: '[-i eth0] [-D]', expectsArgument: false, canRunDirectly: true },
  capinfos: { syntax: '<file.pcap>', expectsArgument: true, canRunDirectly: true },
  nc: { syntax: '[-zv] <host> <port>', expectsArgument: true, canRunDirectly: false },
  netcat: { syntax: '[-zv] <host> <port>', expectsArgument: true, canRunDirectly: false },
  whois: { syntax: '<domain>', expectsArgument: true, canRunDirectly: true },
  nikto: { syntax: '-h <host>', expectsArgument: true, canRunDirectly: true },
  sqlmap: { syntax: '-u <url>', expectsArgument: false, canRunDirectly: true },
  hydra: { syntax: '<target>', expectsArgument: false, canRunDirectly: true },
  john: { syntax: '<hashes>', expectsArgument: false, canRunDirectly: true },
  'aircrack-ng': { syntax: '<capture.cap>', expectsArgument: false, canRunDirectly: true },
  openssl: { syntax: '<version|rand|genrsa|enc|dgst>', expectsArgument: true, canRunDirectly: false },
  gpg: { syntax: '<--list-keys|--gen-key|-e|-d>', expectsArgument: false, canRunDirectly: true },
  gnupg: { syntax: '<--list-keys|--gen-key>', expectsArgument: false, canRunDirectly: true },
  hashcat: { syntax: '<-m mode|-b> <hashes>', expectsArgument: false, canRunDirectly: true },
  'bitcoin-cli': { syntax: '<getblockchaininfo|getmempoolinfo|getrawtransaction|getblock|getutxos|validateaddress>', expectsArgument: true, canRunDirectly: false },
  electrum: { syntax: '<getbalance|listaddresses|utxo|history|fee|create>', expectsArgument: true, canRunDirectly: false },
  'monero-wallet-cli': { syntax: '<--version|address|balance|status>', expectsArgument: false, canRunDirectly: true },
  'foundry-cast': { syntax: '<block-number|gas-price|call|sig|keccak|from-wei>', expectsArgument: true, canRunDirectly: false },
  cast: { syntax: '<block-number|gas-price|balance|nonce|code|call|tx|block|sig|4byte|keccak|from-wei>', expectsArgument: true, canRunDirectly: false },
  strace: { syntax: '[-c] <bin>', expectsArgument: false, canRunDirectly: true },
  lsof: { syntax: '[-i]', expectsArgument: false, canRunDirectly: true },
  strings: { syntax: '<file>', expectsArgument: true, canRunDirectly: true },
  objdump: { syntax: '[-d] <bin>', expectsArgument: false, canRunDirectly: true },
  readelf: { syntax: '[-h] <bin>', expectsArgument: false, canRunDirectly: true },
  socat: { syntax: '<addr1> <addr2>', expectsArgument: false, canRunDirectly: true },
  git: { syntax: '<status|log|version>', expectsArgument: true, canRunDirectly: true },
  tmux: { expectsArgument: false, canRunDirectly: true },
  jq: { syntax: '[filter]', expectsArgument: false, canRunDirectly: true },
  tree: { syntax: '[dir]', expectsArgument: false, canRunDirectly: true },
  ssh: { syntax: '[user@]host', expectsArgument: true, canRunDirectly: true },
  pip: { syntax: '<list|install> [pkg]', expectsArgument: true, canRunDirectly: true },
  pip3: { syntax: '<list|install> [pkg]', expectsArgument: true, canRunDirectly: true },
  sqlite3: { expectsArgument: false, canRunDirectly: true },
  cmatrix: { expectsArgument: false, canRunDirectly: true },
  cowsay: { syntax: '<message>', expectsArgument: true, canRunDirectly: true }
};

const APK_ACTIONS: Array<{ action: string; syntax?: string; desc: string; expectsArgument?: boolean; canRunDirectly?: boolean }> = [
  { action: 'update', desc: 'Refresh Alpine package index repositories', expectsArgument: false, canRunDirectly: true },
  { action: 'upgrade', desc: 'Upgrade all installed Alpine packages', expectsArgument: false, canRunDirectly: true },
  { action: 'add', syntax: '<pkg|bundle...>', desc: 'Install packages or cybersecurity bundles', expectsArgument: true, canRunDirectly: false },
  { action: 'del', syntax: '<pkg>', desc: 'Uninstall a package from Alpine VFS', expectsArgument: true, canRunDirectly: false },
  { action: 'info', desc: 'List currently installed apk packages', expectsArgument: false, canRunDirectly: true }
];

const COMMAND_SUBSUGGESTIONS: Record<string, Array<{ arg: string; desc: string; run?: boolean }>> = {
  openssl: [
    { arg: 'version', desc: 'Display installed OpenSSL library version', run: true },
    { arg: 'rand -hex 32', desc: 'Generate 32 random hexadecimal bytes', run: true },
    { arg: 'genrsa -out key.pem', desc: 'Generate a 2048-bit RSA private key file', run: true },
    { arg: 'dgst', desc: 'Compute SHA256 digest for file or stdin', run: true },
    { arg: 'enc -aes-256-cbc -out secret.enc', desc: 'Encrypt payload using AES-256-CBC', run: true },
    { arg: 's_client -connect google.com:443', desc: 'Inspect remote TLS certificate chain', run: true }
  ],
  gpg: [
    { arg: '--list-keys', desc: 'List public OpenPGP keys in keyring', run: true },
    { arg: '--version', desc: 'Display GnuPG version and ciphers', run: true },
    { arg: '--gen-key', desc: 'Generate a new OpenPGP keypair', run: true }
  ],
  hashcat: [
    { arg: '-m 0 -a 0 hashes.txt wordlist.txt', desc: 'Run MD5 dictionary attack', run: true },
    { arg: '-b', desc: 'Run Hashcat hash-rate benchmark', run: true },
    { arg: '--version', desc: 'Show Hashcat version', run: true }
  ],
  'bitcoin-cli': [
    { arg: 'getblockchaininfo', desc: 'Query live Bitcoin chain height & best block hash via mempool.space', run: true },
    { arg: 'getblockcount', desc: 'Print latest live Bitcoin block height', run: true },
    { arg: 'getmempoolinfo', desc: 'Inspect live unconfirmed mempool size & recommended sat/vB fees', run: true },
    { arg: 'estimatesmartfee 6', desc: 'Estimate sat/vB and BTC/kvB fee rate for 6-block target', run: true },
    { arg: 'getblock 0', desc: 'Inspect Bitcoin block header by height or hash', run: true },
    { arg: 'getutxos bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq', desc: 'List live spendable UTXOs for a Bitcoin address', run: true },
    { arg: 'validateaddress bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq', desc: 'Validate a Bitcoin Bech32/Taproot address', run: true }
  ],
  electrum: [
    { arg: 'fee', desc: 'Fetch live mempool.space recommended sat/vB fees', run: true },
    { arg: 'utxo bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq', desc: 'Inspect live unspent outputs (UTXOs) for a BTC address', run: true },
    { arg: 'history bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq', desc: 'Fetch recent Bitcoin transaction history', run: true },
    { arg: 'getbalance', desc: 'Check Electrum SPV confirmed balance', run: true },
    { arg: 'listaddresses', desc: 'List derived BIP-84 wallet addresses', run: true },
    { arg: 'create', desc: 'Create a new BIP-39 SegWit wallet', run: true }
  ],
  'monero-wallet-cli': [
    { arg: '--version', desc: 'Print Monero privacy CLI version', run: true },
    { arg: 'address', desc: 'Display primary stealth Monero address', run: true },
    { arg: 'balance', desc: 'Check unlocked XMR balance', run: true },
    { arg: 'status', desc: 'Show RingCT daemon sync status', run: true }
  ],
  tshark: [
    { arg: '-i eth0 -c 5', desc: 'Capture and dissect 5 packets on eth0', run: true },
    { arg: '-D', desc: 'List available capture interfaces', run: true },
    { arg: '--version', desc: 'Show Wireshark CLI version info', run: true }
  ],
  git: [
    { arg: 'status', desc: 'Show working tree status on branch main', run: true },
    { arg: 'log', desc: 'Show commit history log', run: true },
    { arg: '--version', desc: 'Show Git version info', run: true }
  ],
  import: [
    { arg: 'files', desc: 'Open Quick Import Hub (local files & folders)', run: true },
    { arg: 'paste', desc: 'Open Quick Import Hub (paste snippet)', run: true },
    { arg: 'url', desc: 'Open Quick Import Hub (raw GitHub/Gist URL)', run: true }
  ],
  upload: [
    { arg: 'files', desc: 'Open Quick Import Hub (local files & folders)', run: true },
    { arg: 'paste', desc: 'Open Quick Import Hub (paste snippet)', run: true },
    { arg: 'url', desc: 'Open Quick Import Hub (raw GitHub/Gist URL)', run: true }
  ],
  uname: [
    { arg: '-a', desc: 'Print all kernel, hostname, and arch details', run: true }
  ],
  ls: [
    { arg: '-la', desc: 'Long format including dotfiles', run: true },
    { arg: '-l', desc: 'Detailed permissions, size, and date format', run: true },
    { arg: '-a', desc: 'Include hidden entries starting with .', run: true }
  ],
  rm: [
    { arg: '-rf', desc: 'Recursively remove directories without prompt', run: false }
  ],
  mkdir: [
    { arg: '-p', desc: 'Create parent directories automatically', run: false }
  ],
  curl: [
    { arg: '-I https://example.com', desc: 'Fetch HTTP response headers only', run: true }
  ],
  pip: [
    { arg: 'list', desc: 'List installed Python packages', run: true },
    { arg: 'install scapy', desc: 'Install Python package (e.g. scapy)', run: true }
  ],
  pip3: [
    { arg: 'list', desc: 'List installed Python packages', run: true },
    { arg: 'install scapy', desc: 'Install Python package (e.g. scapy)', run: true }
  ],
  snippets: [
    { arg: 'list', desc: 'List all loaded user aliases and command macros', run: true },
    { arg: 'edit', desc: 'Open active ~/.ish_snippets file in GUI Editor', run: true },
    { arg: 'files', desc: 'Show configured VFS snippet source files', run: true }
  ],
  source: [
    { arg: '~/.zshrc', desc: 'Reload ~/.zshrc shell environment, aliases, and prompt', run: true },
    { arg: '~/.ish_snippets', desc: 'Reload user aliases and macros', run: true }
  ],
  export: [
    { arg: 'PROMPT="%n@%m:%~# "', desc: 'Restore default zsh prompt format', run: true },
    { arg: 'USER=root', desc: 'Set active shell username', run: true }
  ],
  wallet: [
    { arg: 'status', desc: 'Print active MetaMask / wallet connection, network, balance & $WALLET', run: true },
    { arg: 'connect', desc: 'Connect MetaMask / browser wallet provider', run: true },
    { arg: 'balance', desc: 'Query live on-chain native balance for $WALLET', run: true },
    { arg: 'portfolio', desc: 'Scan native & ERC-20 holdings across 7 EVM networks', run: true },
    { arg: 'tokens', desc: 'Scan USDC/USDT/WETH/DAI/UNI/LINK or custom ERC-20 balance', run: true },
    { arg: 'inspect', desc: 'Check EOA vs Smart Contract bytecode, EIP-55 checksum & nonce', run: true },
    { arg: 'gas', desc: 'Live gas Gwei tracker across 7 EVM chains + Bitcoin sat/vB', run: true },
    { arg: 'block latest', desc: 'Inspect latest EVM block utilization, gas limit & baseFee', run: true },
    { arg: 'tx 0x', desc: 'Inspect EVM transaction receipt or Bitcoin TXID', run: false },
    { arg: 'decode 0xa9059cbb', desc: 'Decode 4-byte EVM method selector & ABI arguments', run: false },
    { arg: 'accounts', desc: 'List or switch MetaMask accounts', run: true },
    { arg: 'chain base', desc: 'Switch MetaMask chain (mainnet|base|arbitrum|optimism|polygon|bsc|sepolia)', run: true },
    { arg: 'sign "Verify iSH session"', desc: 'Prompt MetaMask personal_sign signature', run: true },
    { arg: 'rpc eth_blockNumber', desc: 'Execute live JSON-RPC via connected MetaMask chain', run: true },
    { arg: 'transfer', desc: 'Open 4-step Transfer Funds modal or send: wallet transfer <to> <amt|max>', run: true },
    { arg: 'auto-sweep', desc: 'Auto-sweep all ERC-20 tokens first, re-estimate gas, then send max native', run: false },
    { arg: 'env', desc: 'Show exported $WALLET & $METAMASK_ADDRESS variables', run: true },
    { arg: 'seeds', desc: 'Open Seed Search & Local Vault', run: true }
  ],
  metamask: [
    { arg: 'status', desc: 'Show active MetaMask account, chain, balance & $WALLET env', run: true },
    { arg: 'connect', desc: 'Connect MetaMask browser extension', run: true },
    { arg: 'balance', desc: 'Fetch live native balance via MetaMask', run: true },
    { arg: 'portfolio', desc: 'Scan multi-chain EVM balances & ERC-20 tokens', run: true },
    { arg: 'tokens', desc: 'Scan preset or custom ERC-20 balances', run: true },
    { arg: 'gas', desc: 'Live cross-chain EVM gas & Bitcoin mempool fee tracker', run: true },
    { arg: 'accounts', desc: 'List or request MetaMask account permissions', run: true },
    { arg: 'chain base', desc: 'Switch MetaMask network (mainnet|base|arbitrum|optimism|polygon|bsc|sepolia)', run: true },
    { arg: 'sign "Verify iSH session"', desc: 'Sign message with MetaMask personal_sign', run: true },
    { arg: 'rpc eth_gasPrice', desc: 'Run live JSON-RPC query through MetaMask', run: true },
    { arg: 'transfer', desc: 'Open Transfer Funds or send: metamask transfer <to> <amt|max>', run: true },
    { arg: 'auto-sweep', desc: 'Auto-sweep all ERC-20 tokens first, re-estimate gas, then send max native', run: false }
  ],
  crypto: [
    { arg: 'market', desc: 'Live spot prices, 24h change & market cap (BTC, ETH, SOL, ARB, OP, LINK, AAVE)', run: true },
    { arg: 'gas', desc: 'Live Gwei & 21k transfer cost across 7 EVM chains + Bitcoin sat/vB', run: true },
    { arg: 'mempool', desc: 'Live Bitcoin tip height, mempool vsize & recommended sat/vB fees', run: true },
    { arg: 'chains', desc: 'List all 7 supported EVM chains with live block heights & chain IDs', run: true },
    { arg: 'address', desc: 'Deep Bitcoin UTXO / EVM contract & nonce / Solana account profiler', run: false },
    { arg: 'ens vitalik.eth', desc: 'Live Ethereum mainnet ENS forward or reverse lookup', run: true },
    { arg: 'token 0xdAC17F958D2ee523a2206206994597C13D831ec7 mainnet', desc: 'Inspect ERC-20 name, symbol, decimals & totalSupply', run: true },
    { arg: 'allowance', desc: 'Check live ERC-20 spending allowance (flags unlimited approval)', run: false },
    { arg: 'portfolio', desc: 'Multi-chain EVM balance & ERC-20 token holdings matrix', run: true },
    { arg: 'tokens', desc: 'Scan ERC-20 contract holdings on active chain', run: true },
    { arg: 'tx', desc: 'Inspect live Bitcoin TXID or EVM transaction receipt & decoded method', run: false },
    { arg: 'block latest', desc: 'Inspect live EVM or Bitcoin ("crypto block btc") block header', run: true },
    { arg: 'hash sha256 "hello crypto"', desc: 'Compute sha256, sha512, sha1, keccak256, or ripemd160 digest', run: true },
    { arg: 'hmac sha256 secret "message"', desc: 'Compute Web Crypto HMAC-SHA256 or HMAC-SHA512 digest', run: true },
    { arg: 'base64 encode "hello web3"', desc: 'Encode or decode UTF-8 <-> Base64 strings', run: true },
    { arg: 'hex encode "hello web3"', desc: 'Encode or decode UTF-8 <-> 0x hex strings', run: true },
    { arg: 'base58 encode "hello btc"', desc: 'Encode or decode Base58 (preserves leading zero bytes)', run: true },
    { arg: 'jwt', desc: 'Decode JWT header, payload JSON & exp/iat timestamps', run: false },
    { arg: 'rand 32 hex', desc: 'Generate cryptographically secure random bytes (hex or base64)', run: true },
    { arg: 'uuid', desc: 'Generate RFC 4122 random UUID v4', run: true },
    { arg: 'entropy "CorrectHorseBatteryStaple!"', desc: 'Calculate Shannon & pool entropy bits for a passphrase', run: true },
    { arg: 'keypair', desc: 'Generate a fresh local EVM secp256k1 keypair & BIP-39 mnemonic', run: true },
    { arg: 'derive', desc: 'Derive EVM address(es) from private key or BIP-39 mnemonic', run: false },
    { arg: 'sign-local', desc: 'Sign an EIP-191 personal_sign message locally with a private key', run: false },
    { arg: 'verify', desc: 'Recover & verify EIP-191 message signer address from signature', run: false },
    { arg: 'encode "transfer(address,uint256)" 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045 1000000', desc: 'ABI-encode smart contract calldata via ethers Interface', run: true },
    { arg: 'decode 0xa9059cbb000000000000000000000000d8da6bf26964af9d7eed9e03e53415d37aa960450000000000000000000000000000000000000000000000000de0b6b3a7640000', desc: 'Decode ERC-20 transfer(address,uint256) calldata words', run: true },
    { arg: '4byte 0xa9059cbb', desc: 'Look up known 4-byte EVM ABI selector', run: true },
    { arg: 'sig "transfer(address,uint256)"', desc: 'Compute Keccak-256 4-byte Solidity selector & topic0', run: true },
    { arg: 'keccak "hello ethereum"', desc: 'Compute raw Ethereum Keccak-256 hash digest', run: true },
    { arg: 'rlp \'["0x01","0x02"]\'', desc: 'RLP encode JSON array/string or decode 0x hex payload', run: true },
    { arg: 'create 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045 0', desc: 'Compute deterministic EVM CREATE contract address', run: true },
    { arg: 'create2', desc: 'Compute deterministic EVM CREATE2 contract address', run: false },
    { arg: 'namehash vitalik.eth', desc: 'Compute EIP-137 ENS namehash', run: true },
    { arg: 'checksum 0xd8da6bf26964af9d7eed9e03e53415d37aa96045', desc: 'Convert/validate EIP-55 mixed-case address checksum', run: true },
    { arg: 'units 1.5 eth', desc: 'Convert wei/gwei/eth, sat/btc, or lamports/sol', run: true },
    { arg: 'bip39 "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about"', desc: 'Analyze BIP-39 mnemonic entropy, SHA-256 fingerprint & HD paths', run: true }
  ],
  cast: [
    { arg: 'block-number', desc: 'Print latest canonical EVM block height', run: true },
    { arg: 'gas-price', desc: 'Print live gas price in Wei & Gwei', run: true },
    { arg: 'chain-id', desc: 'Print active EVM chain ID & network', run: true },
    { arg: 'balance 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045', desc: 'Query ETH native balance for an address', run: true },
    { arg: 'nonce 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045', desc: 'Query confirmed vs pending nonce', run: true },
    { arg: 'code 0xdAC17F958D2ee523a2206206994597C13D831ec7', desc: 'Inspect contract bytecode size on-chain', run: true },
    { arg: 'call 0xdAC17F958D2ee523a2206206994597C13D831ec7 "totalSupply()" mainnet', desc: 'Execute read-only eth_call against smart contract', run: true },
    { arg: 'sig "transfer(address,uint256)"', desc: 'Compute 4-byte Solidity function selector', run: true },
    { arg: '4byte 0xa9059cbb', desc: 'Look up 4-byte EVM method signature', run: true },
    { arg: 'keccak "Transfer(address,address,uint256)"', desc: 'Compute Keccak-256 topic0 / message digest', run: true },
    { arg: 'checksum 0xd8da6bf26964af9d7eed9e03e53415d37aa96045', desc: 'Convert address to EIP-55 checksum', run: true },
    { arg: 'to-wei 1.5 eth', desc: 'Convert ETH or Gwei decimal amount to exact Wei', run: true },
    { arg: 'from-wei 1500000000000000000', desc: 'Convert Wei to ETH & Gwei', run: true }
  ]
};

const PATH_ACCEPTING_COMMANDS = new Set([
  'cd',
  'ls',
  'll',
  'cat',
  'touch',
  'mkdir',
  'rm',
  'nano',
  'vi',
  'tree',
  'strings',
  'source'
]);

const DIR_PREFERRED_COMMANDS = new Set(['cd', 'tree']);

function splitLastChainSegment(rawInput: string): {
  leadingChain: string;
  trailingSegment: string;
  isAfterPipe: boolean;
} {
  let inSingle = false;
  let inDouble = false;
  let lastBreakIdx = -1;
  let breakLength = 0;
  let lastOpWasPipe = false;

  for (let i = 0; i < rawInput.length; i++) {
    const ch = rawInput[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
    } else if (!inSingle && !inDouble) {
      if (rawInput.slice(i, i + 2) === '&&') {
        lastBreakIdx = i;
        breakLength = 2;
        lastOpWasPipe = false;
        i++;
      } else if (ch === '|' && rawInput[i + 1] !== '|') {
        lastBreakIdx = i;
        breakLength = 1;
        lastOpWasPipe = true;
      } else if (ch === ';') {
        lastBreakIdx = i;
        breakLength = 1;
        lastOpWasPipe = false;
      }
    }
  }

  if (lastBreakIdx === -1) {
    return {
      leadingChain: '',
      trailingSegment: rawInput,
      isAfterPipe: false
    };
  }

  const splitEnd = lastBreakIdx + breakLength;
  // Preserve single clean spacing after operator
  const rawAfter = rawInput.slice(splitEnd);
  const leadingSpacesMatch = rawAfter.match(/^\s*/);
  const preservedSpace = leadingSpacesMatch?.[0] || ' ';
  return {
    leadingChain: rawInput.slice(0, splitEnd) + preservedSpace,
    trailingSegment: rawAfter.slice(preservedSpace.length),
    isAfterPipe: lastOpWasPipe
  };
}

function splitSegmentTokens(segment: string): {
  tokens: string[];
  hasTrailingSpace: boolean;
  leadingWhitespace: string;
} {
  const leadingMatch = segment.match(/^\s*/);
  const leadingWhitespace = leadingMatch?.[0] || '';
  const body = segment.slice(leadingWhitespace.length);
  const hasTrailingSpace = /\s$/.test(body);

  const tokens: string[] = [];
  let current = '';
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      current += ch;
    } else if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      current += ch;
    } else if (/\s/.test(ch) && !inSingle && !inDouble) {
      if (current.length > 0) {
        tokens.push(current);
        current = '';
      }
    } else {
      current += ch;
    }
  }
  if (current.length > 0) {
    tokens.push(current);
  }

  return { tokens, hasTrailingSpace, leadingWhitespace };
}

function scoreMatch(target: string, query: string, secondaryText = ''): number {
  if (!query) return 100;
  const t = target.toLowerCase();
  const q = query.toLowerCase();

  if (t === q) return 1000;
  if (t.startsWith(q)) return 850 - Math.min(200, target.length);
  if (t.includes(q)) return 500 - t.indexOf(q);
  if (secondaryText && secondaryText.toLowerCase().includes(q)) return 250;
  return 0;
}

function formatBytesShort(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getPathCompletions(
  cmdName: string,
  argPrefix: string,
  previousTokens: string[],
  leadingChain: string,
  fs: VFileSystem,
  cwd: string
): CommandSuggestion[] {
  const unquoted = argPrefix.replace(/^['"]|['"]$/g, '');
  const useTilde = unquoted.startsWith('~/');
  const effectiveRaw = useTilde ? `/home/root/${unquoted.slice(2)}` : unquoted;

  const lastSlashIdx = effectiveRaw.lastIndexOf('/');
  const dirPart = lastSlashIdx >= 0 ? effectiveRaw.slice(0, lastSlashIdx + 1) : '';
  const namePrefix = lastSlashIdx >= 0 ? effectiveRaw.slice(lastSlashIdx + 1) : effectiveRaw;

  const targetDirAbs = dirPart
    ? resolveAbsolutePath(cwd, dirPart)
    : cwd;

  const dirNode = getNode(fs, targetDirAbs);
  if (!dirNode || dirNode.type !== 'dir' || !dirNode.children) {
    return [];
  }

  const preferDirs = DIR_PREFERRED_COMMANDS.has(cmdName);
  const showDotfiles = namePrefix.startsWith('.');
  const baseCommandText = `${leadingChain}${previousTokens.join(' ')} `;

  const rawTypedDirPart = useTilde
    ? `~/${unquoted.slice(2, Math.max(2, unquoted.lastIndexOf('/') + 1))}`
    : unquoted.includes('/')
    ? unquoted.slice(0, unquoted.lastIndexOf('/') + 1)
    : '';

  const candidates = dirNode.children
    .filter(child => showDotfiles || !child.startsWith('.'))
    .map(child => {
      const childAbs = targetDirAbs === '/' ? `/${child}` : `${targetDirAbs}/${child}`;
      const node = getNode(fs, childAbs);
      return { child, node };
    })
    .filter(({ node }) => Boolean(node))
    .filter(({ child }) =>
      namePrefix ? child.toLowerCase().includes(namePrefix.toLowerCase()) : true
    )
    .filter(({ node }) => !preferDirs || node?.type === 'dir');

  candidates.sort((a, b) => {
    const scoreA = scoreMatch(a.child, namePrefix) + (a.node?.type === 'dir' ? 40 : 0);
    const scoreB = scoreMatch(b.child, namePrefix) + (b.node?.type === 'dir' ? 40 : 0);
    if (scoreB !== scoreA) return scoreB - scoreA;
    return a.child.localeCompare(b.child);
  });

  return candidates.slice(0, 12).map(({ child, node }) => {
    const isDir = node?.type === 'dir';
    const completedPath = `${rawTypedDirPart}${child}${isDir ? '/' : ''}`;
    return {
      id: `path:${completedPath}`,
      insertText: `${baseCommandText}${completedPath}`,
      displayLabel: completedPath,
      category: 'path',
      sourceBadge: isDir ? 'dir' : 'file',
      metaBadge: isDir
        ? `${node?.children?.length ?? 0} items`
        : formatBytesShort(node?.size ?? 0),
      description: isDir
        ? `Directory inside ${targetDirAbs}`
        : `File in ${targetDirAbs}`,
      expectsArgument: false,
      canRunDirectly: !isDir,
      matchQuery: namePrefix
    };
  });
}

export function getTerminalAutocompleteSuggestions(
  input: string,
  installedPackages: string[],
  fs: VFileSystem,
  cwd: string
): AutocompleteResult {
  if (!input || !input.trim()) {
    return { suggestions: [], contextLabel: '', mode: 'command' };
  }

  const { leadingChain, trailingSegment, isAfterPipe } = splitLastChainSegment(input);
  const { tokens, hasTrailingSpace, leadingWhitespace } = splitSegmentTokens(trailingSegment);
  const chainPrefix = `${leadingChain}${leadingWhitespace}`;

  // Case 1: Typing command name (single token, no space after it yet)
  if (tokens.length === 0 || (tokens.length === 1 && !hasTrailingSpace)) {
    const query = tokens[0] || '';
    const installedSet = new Set(installedPackages);
    const seenCommands = new Set<string>();
    const results: Array<{ item: CommandSuggestion; score: number }> = [];

    // 1. User-defined aliases & command macros from configured snippet files
    const { snippets: userSnippets } = collectUserSnippets(fs, getConfiguredSnippetFiles());
    userSnippets.forEach(snip => {
      if (seenCommands.has(snip.name)) return;
      const sc = scoreMatch(
        snip.name,
        query,
        `${snip.command} ${snip.description || ''}`
      );
      if (sc > 0) {
        seenCommands.add(snip.name);
        const sourceFile = snip.sourcePath.split('/').pop() || snip.sourcePath;
        results.push({
          score: sc + 45,
          item: {
            id: `snippet:${snip.sourcePath}:${snip.name}`,
            insertText: `${chainPrefix}${snip.name}`,
            displayLabel: snip.name,
            syntaxHint: snip.argHints.length > 0 ? snip.argHints.join(' ') : undefined,
            category: 'snippet',
            sourceBadge: snip.kind,
            metaBadge: sourceFile,
            description: snip.description
              ? `${snip.description} — ${snip.command}`
              : `Shortcut → ${snip.command}`,
            expectsArgument: snip.requiresArgs || snip.hasPlaceholders,
            canRunDirectly: !snip.requiresArgs,
            matchQuery: query
          }
        });
      }
    });

    // 1a. Pull from installed apk packages (mapped via INITIAL_PACKAGES)
    INITIAL_PACKAGES.forEach(pkg => {
      if (!installedSet.has(pkg.name)) return;
      pkg.commands.forEach(cmd => {
        if (seenCommands.has(cmd)) return;
        const meta = PACKAGE_SYNTAX_HINTS[cmd] || {};
        const sc = scoreMatch(cmd, query, `${pkg.name} ${pkg.description}`);
        if (sc > 0) {
          seenCommands.add(cmd);
          results.push({
            score: sc + 25 + (isAfterPipe && (cmd === 'jq' || cmd === 'strings') ? 150 : 0),
            item: {
              id: `apk-cmd:${cmd}`,
              insertText: `${chainPrefix}${cmd}`,
              displayLabel: cmd,
              syntaxHint: meta.syntax,
              category: 'apk-installed',
              sourceBadge: 'apk',
              metaBadge: pkg.version,
              description: `${pkg.description} (pkg: ${pkg.name})`,
              expectsArgument: meta.expectsArgument ?? false,
              canRunDirectly: meta.canRunDirectly ?? true,
              matchQuery: query
            }
          });
        }
      });
    });

    // 1b. Include custom packages installed dynamically via `apk add <customName>`
    installedPackages.forEach(pkgName => {
      const inCatalog = INITIAL_PACKAGES.some(p => p.name === pkgName);
      if (inCatalog || seenCommands.has(pkgName)) return;
      const sc = scoreMatch(pkgName, query, 'custom apk package');
      if (sc > 0) {
        seenCommands.add(pkgName);
        results.push({
          score: sc + 15,
          item: {
            id: `apk-custom:${pkgName}`,
            insertText: `${chainPrefix}${pkgName}`,
            displayLabel: pkgName,
            category: 'apk-installed',
            sourceBadge: 'apk',
            metaBadge: 'installed',
            description: `Custom package installed via apk`,
            expectsArgument: false,
            canRunDirectly: true,
            matchQuery: query
          }
        });
      }
    });

    // 1c. Pull from common Alpine / Linux built-in commands
    COMMON_LINUX_COMMANDS.forEach(cmd => {
      if (seenCommands.has(cmd.name)) return;
      const sc = scoreMatch(cmd.name, query, cmd.description);
      if (sc > 0) {
        seenCommands.add(cmd.name);
        results.push({
          score: sc + (isAfterPipe && cmd.name === 'grep' ? 180 : 0),
          item: {
            id: `linux:${cmd.name}`,
            insertText: `${chainPrefix}${cmd.name}`,
            displayLabel: cmd.name,
            syntaxHint: cmd.syntax,
            category: 'linux-cmd',
            sourceBadge: 'linux',
            metaBadge: 'builtin',
            description: cmd.description,
            expectsArgument: cmd.expectsArgument ?? false,
            canRunDirectly: cmd.canRunDirectly ?? true,
            matchQuery: query
          }
        });
      }
    });

    results.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.item.displayLabel.localeCompare(b.item.displayLabel);
    });

    return {
      suggestions: results.slice(0, 14).map(r => r.item),
      contextLabel: isAfterPipe
        ? 'Pipe Filter & Installed Commands'
        : 'User Snippets, apk Packages & Linux Commands',
      mode: 'command'
    };
  }

  // Case 2: Completing arguments for a known command
  const cmdName = tokens[0];
  const activeArg = hasTrailingSpace ? '' : tokens[tokens.length - 1];
  const prevTokens = hasTrailingSpace ? tokens : tokens.slice(0, -1);

  // 2a. `apk ...` intelligent completion
  if (cmdName === 'apk') {
    const nonFlagArgs = tokens.slice(1).filter(t => !t.startsWith('-'));
    const action = nonFlagArgs[0];

    // Still typing action word: `apk u`, `apk a`, `apk `
    const isTypingAction =
      tokens.length === 1 ||
      (!hasTrailingSpace && tokens.length >= 2 && tokens[tokens.length - 1] === action && nonFlagArgs.length === 1);

    if (!action || isTypingAction) {
      const actionQuery = !hasTrailingSpace ? activeArg : '';
      const matchedActions = APK_ACTIONS.filter(a =>
        !actionQuery ? true : a.action.toLowerCase().includes(actionQuery.toLowerCase())
      ).sort(
        (a, b) => scoreMatch(b.action, actionQuery) - scoreMatch(a.action, actionQuery)
      );

      return {
        suggestions: matchedActions.map(a => ({
          id: `apk-act:${a.action}`,
          insertText: `${chainPrefix}apk ${a.action}`,
          displayLabel: `apk ${a.action}`,
          syntaxHint: a.syntax,
          category: 'apk-action',
          sourceBadge: 'apk',
          metaBadge: 'subcmd',
          description: a.desc,
          expectsArgument: a.expectsArgument ?? false,
          canRunDirectly: a.canRunDirectly ?? false,
          matchQuery: actionQuery
        })),
        contextLabel: 'apk Package Manager Actions',
        mode: 'apk-action'
      };
    }

    // Typing package / bundle name after `apk add ...`
    if (action === 'add') {
      const installedSet = new Set(installedPackages);
      const pkgQuery = hasTrailingSpace ? '' : activeArg;
      const baseInsert = `${chainPrefix}${prevTokens.join(' ')} `;
      const items: Array<{ item: CommandSuggestion; score: number }> = [];

      INITIAL_PACKAGES.forEach(pkg => {
        const sc = scoreMatch(pkg.name, pkgQuery, `${pkg.description} ${pkg.category}`);
        if (sc > 0) {
          const isAlready = installedSet.has(pkg.name);
          items.push({
            score: sc + (isAlready ? -120 : 40),
            item: {
              id: `apk-pkg:${pkg.name}`,
              insertText: `${baseInsert}${pkg.name}`,
              displayLabel: pkg.name,
              category: isAlready ? 'apk-installed' : 'apk-available',
              sourceBadge: isAlready ? 'installed' : 'apk pkg',
              metaBadge: `${pkg.version} · ${pkg.size}`,
              description: pkg.description,
              expectsArgument: false,
              canRunDirectly: true,
              matchQuery: pkgQuery
            }
          });
        }
      });

      Object.entries(BUNDLE_ALIASES).forEach(([alias, bundlePkgs]) => {
        const sc = scoreMatch(alias, pkgQuery, bundlePkgs.join(' '));
        if (sc > 0) {
          items.push({
            score: sc + 15,
            item: {
              id: `apk-bundle:${alias}`,
              insertText: `${baseInsert}${alias}`,
              displayLabel: alias,
              category: 'apk-available',
              sourceBadge: 'bundle',
              metaBadge: `${bundlePkgs.length} pkgs`,
              description: `Installs: ${bundlePkgs.join(', ')}`,
              expectsArgument: false,
              canRunDirectly: true,
              matchQuery: pkgQuery
            }
          });
        }
      });

      items.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return a.item.displayLabel.localeCompare(b.item.displayLabel);
      });

      return {
        suggestions: items.slice(0, 14).map(i => i.item),
        contextLabel: 'Available apk Packages & Bundles',
        mode: 'apk-add'
      };
    }

    // Typing package name after `apk del ...`
    if (action === 'del') {
      const pkgQuery = hasTrailingSpace ? '' : activeArg;
      const baseInsert = `${chainPrefix}${prevTokens.join(' ')} `;
      const matched = installedPackages
        .map(name => ({
          name,
          meta: INITIAL_PACKAGES.find(p => p.name === name),
          score: scoreMatch(name, pkgQuery)
        }))
        .filter(x => x.score > 0)
        .sort((a, b) => b.score - a.score);

      return {
        suggestions: matched.slice(0, 12).map(({ name, meta }) => ({
          id: `apk-del:${name}`,
          insertText: `${baseInsert}${name}`,
          displayLabel: name,
          category: 'apk-installed',
          sourceBadge: 'installed',
          metaBadge: meta?.version || 'custom',
          description: meta?.description || 'Installed package in Alpine environment',
          expectsArgument: false,
          canRunDirectly: true,
          matchQuery: pkgQuery
        })),
        contextLabel: 'Uninstall Installed apk Package',
        mode: 'apk-del'
      };
    }
  }

  // 2b. Command-specific subcommands/flags (when typing flag or known subcommand)
  const subList = COMMAND_SUBSUGGESTIONS[cmdName];
  if (subList && (activeArg.startsWith('-') || !PATH_ACCEPTING_COMMANDS.has(cmdName) || tokens.length <= 2)) {
    const subQuery = hasTrailingSpace ? '' : activeArg;
    const baseInsert = `${chainPrefix}${prevTokens.join(' ')} `;
    const subMatches = subList
      .map(s => ({ s, score: scoreMatch(s.arg, subQuery, s.desc) }))
      .filter(x => x.score > 0 && (!activeArg || activeArg.startsWith('-') || !PATH_ACCEPTING_COMMANDS.has(cmdName)))
      .sort((a, b) => b.score - a.score)
      .map(({ s }) => ({
        id: `sub:${cmdName}:${s.arg}`,
        insertText: `${baseInsert}${s.arg}`,
        displayLabel: `${cmdName} ${s.arg}`,
        category: s.arg.startsWith('-') ? ('flag' as const) : ('linux-cmd' as const),
        sourceBadge: s.arg.startsWith('-') ? 'flag' : 'arg',
        description: s.desc,
        expectsArgument: !s.run,
        canRunDirectly: Boolean(s.run),
        matchQuery: subQuery
      }));

    if (subMatches.length > 0 && !PATH_ACCEPTING_COMMANDS.has(cmdName)) {
      return {
        suggestions: subMatches.slice(0, 10),
        contextLabel: `${cmdName} Options & Subcommands`,
        mode: 'subcommand'
      };
    }
    // If path-accepting command explicitly starts typing `-` flag
    if (subMatches.length > 0 && activeArg.startsWith('-')) {
      return {
        suggestions: subMatches.slice(0, 10),
        contextLabel: `${cmdName} Flags`,
        mode: 'subcommand'
      };
    }
  }

  // 2c. VFS path completion for file & directory commands or parameterized user macros
  const matchedSnippetCmd = collectUserSnippets(fs, getConfiguredSnippetFiles()).byName.get(cmdName);
  if (PATH_ACCEPTING_COMMANDS.has(cmdName) || matchedSnippetCmd?.hasPlaceholders) {
    const pathSuggestions = getPathCompletions(
      cmdName,
      activeArg,
      prevTokens,
      chainPrefix,
      fs,
      cwd
    );
    if (pathSuggestions.length > 0) {
      return {
        suggestions: pathSuggestions,
        contextLabel: `Paths in ${cwd}`,
        mode: 'path'
      };
    }
  }

  return { suggestions: [], contextLabel: '', mode: 'command' };
}
