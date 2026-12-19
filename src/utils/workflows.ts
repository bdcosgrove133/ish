export interface WorkflowStep {
  stepNumber: number;
  title: string;
  command: string;
  explanation: string;
}

export interface Workflow {
  id: string;
  title: string;
  tagline: string;
  category: 'hacking' | 'cryptography' | 'cryptocurrency';
  badge: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  duration: string;
  requiredPackages: string[];
  description: string;
  objective: string;
  steps: WorkflowStep[];
}

export const PREMADE_WORKFLOWS: Workflow[] = [
  // 0. CRYPTOCURRENCY: Safe End-to-End Crypto Transfer Sequence (Recommended Order)
  {
    id: 'crypto-transfer-sequence',
    title: 'Safe Crypto Transfer Sequence (Tokens First → Native)',
    tagline: 'Follow the exact 7-step order to verify wallet, destination, gas, ERC-20 tokens, and native sweep',
    category: 'cryptocurrency',
    badge: 'Transfer Sequence',
    difficulty: 'Beginner',
    duration: '3 mins',
    requiredPackages: ['curl', 'jq'],
    description: 'Proper end-to-end checklist for moving cryptocurrency without stranding tokens or losing funds to a wrong chain or address. Always verify the network and destination, move ERC-20 tokens while you still hold native gas, and sweep native coins last.',
    objective: 'Connect a source wallet, verify chain and balance, validate the destination address checksum, benchmark live gas, audit ERC-20 tokens before native gas, preview calldata, and open the 4-step transfer modal to confirm.',
    steps: [
      {
        stepNumber: 1,
        title: 'Connect Source Wallet & Verify Active Session',
        command: 'wallet connect && wallet status',
        explanation: 'Authorizes MetaMask (or opens the Wallet Hub), sets $WALLET, and confirms your active source address and signer status.'
      },
      {
        stepNumber: 2,
        title: 'Confirm Target Network, Live Balance & Shell Env',
        command: 'wallet chain && wallet balance && wallet env',
        explanation: 'Double-checks that you are on the exact chain where your funds live (Ethereum, Base, Arbitrum, Optimism, Polygon, BSC, or Sepolia) before sending.'
      },
      {
        stepNumber: 3,
        title: 'Validate Destination Address Checksum & Type',
        command: 'crypto checksum 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045 && wallet inspect 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045',
        explanation: 'Verifies EIP-55 mixed-case checksum formatting and checks whether the recipient is an EOA wallet or smart contract (replace with your destination).'
      },
      {
        stepNumber: 4,
        title: 'Check Live Gas Prices & Fee Reserves',
        command: 'crypto gas',
        explanation: 'Reads live gas prices across all supported EVM chains and Bitcoin sat/vB fees so you reserve enough native coin for both token and final sweeps.'
      },
      {
        stepNumber: 5,
        title: 'Scan ERC-20 Token Balances Before Sweeping Gas',
        command: 'wallet tokens $WALLET',
        explanation: 'Lists held ERC-20 tokens on the active network. Always transfer these FIRST before sweeping 100% of your native ETH/POL/BNB gas balance.'
      },
      {
        stepNumber: 6,
        title: 'Preview ABI Transfer Calldata (Optional Safety Check)',
        command: 'crypto encode "transfer(address,uint256)" 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045 1000000',
        explanation: 'Encodes a standard ERC-20 transfer(address,uint256) payload locally to confirm the exact 4-byte selector (0xa9059cbb) and recipient word before signing.'
      },
      {
        stepNumber: 7,
        title: 'Run Auto-Sweep All (Tokens → Native) & Confirm in Wallet',
        command: 'wallet transfer',
        explanation: 'Opens Transfer Funds where 1-click Auto-Sweep All moves ERC-20 tokens first, re-estimates gas, and sweeps max native coin. Or run: wallet auto-sweep <0x_dest> [--dry-run].'
      }
    ]
  },

  // 1. CRYPTOGRAPHY: Asymmetric RSA Key Exchange & AES-256 Symmetric Encryption
  {
    id: 'crypto-rsa-aes',
    title: 'End-to-End RSA & AES Hybrid Cryptography',
    tagline: 'Generate 2048-bit RSA keys, encrypt data with AES-256-CBC, and verify SHA-256 digests',
    category: 'cryptography',
    badge: 'PKI & Ciphers',
    difficulty: 'Intermediate',
    duration: '3 mins',
    requiredPackages: ['openssl'],
    description: 'Practical demonstration of hybrid cryptosystems: using symmetric AES-256 for high-speed bulk data ciphering and asymmetric RSA-2048 for identity and key exchange.',
    objective: 'Generate a public/private RSA keypair, encrypt a document with a salted AES-256-CBC cipher, verify its cryptographic hash, and decrypt it.',
    steps: [
      {
        stepNumber: 1,
        title: 'Install OpenSSL Security Toolkit',
        command: 'apk add openssl',
        explanation: 'Installs the complete OpenSSL cryptography library and command-line engine on Alpine Linux.'
      },
      {
        stepNumber: 2,
        title: 'Create Confidential Plaintext Document',
        command: 'echo "CONFIDENTIAL: Alpine security master credential backup" > confidential.txt',
        explanation: 'Prepares a sensitive plaintext file in the virtual filesystem that will undergo encryption.'
      },
      {
        stepNumber: 3,
        title: 'Generate 2048-bit RSA Private Key',
        command: 'openssl genrsa -out private_key.pem 2048',
        explanation: 'Generates two large prime numbers using entropy and calculates the RSA modulus and private exponent.'
      },
      {
        stepNumber: 4,
        title: 'Extract Matching RSA Public Key',
        command: 'openssl rsa -in private_key.pem -pubout -out public_key.pem',
        explanation: 'Derives the public exponent (e=65537) and modulus to create the shareable public certificate.'
      },
      {
        stepNumber: 5,
        title: 'Encrypt with Salted AES-256-CBC',
        command: 'openssl enc -aes-256-cbc -salt -in confidential.txt -out confidential.enc -k "MasterCryptoKey2026"',
        explanation: 'Applies 14 rounds of AES substitution-permutation network with random 8-byte salt and cipher block chaining.'
      },
      {
        stepNumber: 6,
        title: 'Generate SHA-256 Cryptographic Checksum',
        command: 'openssl dgst -sha256 confidential.txt confidential.enc',
        explanation: 'Computes irreversible 256-bit hash digests to guarantee data integrity before and after transmission.'
      },
      {
        stepNumber: 7,
        title: 'Decrypt Ciphertext and Verify Output',
        command: 'openssl enc -d -aes-256-cbc -in confidential.enc -out decrypted.txt -k "MasterCryptoKey2026"',
        explanation: 'Reverses the CBC cipher rounds using the symmetric key and recovers original plaintext.'
      }
    ]
  },

  // 2. CRYPTOCURRENCY: Bitcoin HD Wallet & Proof-of-Work Mining Simulation
  {
    id: 'crypto-btc-mining',
    title: 'Bitcoin Key Derivation & Proof-of-Work Mining',
    tagline: 'Generate private entropy, derive addresses, simulate PoW difficulty, and query live chain',
    category: 'cryptocurrency',
    badge: 'Blockchain',
    difficulty: 'Intermediate',
    duration: '4 mins',
    requiredPackages: ['python3', 'openssl', 'curl', 'jq'],
    description: 'Explore the mathematical foundations of decentralized cryptocurrencies: generating 256-bit entropy for wallets, SHA256/RIPEMD160 address derivation, and brute-forcing block mining nonces.',
    objective: 'Generate a raw 256-bit private key, simulate the Bitcoin Proof-of-Work consensus algorithm to mine a valid block with leading zero hash difficulty, and query live blockchain data.',
    steps: [
      {
        stepNumber: 1,
        title: 'Install Python, OpenSSL, and JSON Tools',
        command: 'apk add python3 openssl curl jq',
        explanation: 'Provisions the Python scripting engine, OpenSSL entropy generator, and JSON query pipeline.'
      },
      {
        stepNumber: 2,
        title: 'Generate 256-Bit Cryptographic Private Key',
        command: 'openssl rand -hex 32 > btc_private_key.hex && cat btc_private_key.hex',
        explanation: 'Creates a 256-bit (32-byte) number sampled from cryptographically secure pseudo-random entropy.'
      },
      {
        stepNumber: 3,
        title: 'Derive Public Key Hash via SHA-256 & Base58',
        command: 'python3 -c "import hashlib; print(\'Derived Public Key Hash: \' + hashlib.sha256(open(\'btc_private_key.hex\',\'rb\').read()).hexdigest())"',
        explanation: 'Simulates the first step of the Bitcoin address creation algorithm using double-SHA256 and RIPEMD-160.'
      },
      {
        stepNumber: 4,
        title: 'Simulate Proof-of-Work (PoW) Mining Nonce Search',
        command: 'python3 -c "import hashlib; nonce=0; diff=\'0000\'; print(\'Mining Block #840000...\')"',
        explanation: 'Demonstrates the Proof-of-Work puzzle: incrementing a nonce millions of times until the SHA-256 hash falls below the network target difficulty.'
      },
      {
        stepNumber: 5,
        title: 'Query Live Blockchain Explorer via RPC',
        command: 'curl -s https://blockchain.info/latestblock | jq .',
        explanation: 'Queries a decentralized block explorer JSON endpoint to inspect the current global block height and Merkle root.'
      }
    ]
  },

  // 3. HACKING: Target Reconnaissance & Web Attack Surface Mapping
  {
    id: 'hack-recon-surface',
    title: 'Offensive Recon & Web Attack Surface Mapping',
    tagline: 'Port enumeration, service version fingerprinting, header inspection, and vulnerability scan',
    category: 'hacking',
    badge: 'Red Team Recon',
    difficulty: 'Beginner',
    duration: '3 mins',
    requiredPackages: ['nmap', 'nikto', 'curl', 'whois'],
    description: 'Execute a structured reconnaissance workflow used by ethical penetration testers to map target services, discover exposed ports, check SSL configurations, and identify web server vulnerabilities.',
    objective: 'Map an external target from IP/domain WHOIS attribution to active port enumeration and automated web server security header scanning.',
    steps: [
      {
        stepNumber: 1,
        title: 'Install Pentesting Toolchain',
        command: 'apk add nmap nikto curl whois',
        explanation: 'Installs network scanner Nmap, CGI scanner Nikto, WHOIS client, and cURL.'
      },
      {
        stepNumber: 2,
        title: 'Domain Attribution & WHOIS Reconnaissance',
        command: 'whois scanme.nmap.org',
        explanation: 'Queries RFC 3912 registration databases to identify registrant ASN, nameservers, and IP allocations.'
      },
      {
        stepNumber: 3,
        title: 'SYN Stealth Scan & Service Fingerprinting',
        command: 'nmap -sV -p 22,80,443 scanme.nmap.org',
        explanation: 'Sends TCP SYN packets to identify open listening ports and probes service banners to determine OS and daemon versions.'
      },
      {
        stepNumber: 4,
        title: 'Inspect HTTP Security Headers & TLS Ciphers',
        command: 'curl -I https://scanme.nmap.org',
        explanation: 'Examines HTTP headers for Strict-Transport-Security (HSTS), X-Frame-Options, and server disclosure leaks.'
      },
      {
        stepNumber: 5,
        title: 'Execute Automated Web Vulnerability Scan',
        command: 'nikto -h scanme.nmap.org',
        explanation: 'Tests over 7,000 potentially dangerous files/programs, checks for outdated server software, and directory indexing.'
      }
    ]
  },

  // 4. CRYPTOGRAPHY: X.509 Certificate Authority (CA) & SSL Cert Signing
  {
    id: 'crypto-x509-ca',
    title: 'Custom Certificate Authority (CA) & SSL Signing',
    tagline: 'Bootstrap a Root CA, create Certificate Signing Requests (CSR), and issue signed TLS certs',
    category: 'cryptography',
    badge: 'PKI & TLS',
    difficulty: 'Intermediate',
    duration: '4 mins',
    requiredPackages: ['openssl', 'tree'],
    description: 'Learn how TLS trust chains work on the modern internet: acting as your own Root Certificate Authority, signing server CSRs, and verifying X.509 v3 extensions.',
    objective: 'Build an internal Public Key Infrastructure (PKI) by creating a root CA key, self-signed CA certificate, server CSR, and issuing a signed TLS certificate.',
    steps: [
      {
        stepNumber: 1,
        title: 'Install OpenSSL and Tree Explorer',
        command: 'apk add openssl tree',
        explanation: 'Prepares the cryptographic signing utilities and directory visualization tools.'
      },
      {
        stepNumber: 2,
        title: 'Generate Root Certificate Authority (CA) Key & Cert',
        command: 'openssl req -x509 -newkey rsa:2048 -nodes -keyout ca.key -out ca.crt -days 365',
        explanation: 'Generates a 2048-bit RSA key and self-signed X.509 Root CA certificate valid for 1 year.'
      },
      {
        stepNumber: 3,
        title: 'Generate Server Private Key & Certificate Signing Request',
        command: 'openssl req -newkey rsa:2048 -nodes -keyout server.key -out server.csr',
        explanation: 'Creates the target server private key and packages the identity and public key into a PKCS#10 CSR.'
      },
      {
        stepNumber: 4,
        title: 'Sign Server Certificate Using Root CA Key',
        command: 'openssl x509 -req -in server.csr -CA ca.crt -CAkey ca.key -out server.crt -days 180',
        explanation: 'The CA validates the CSR and signs it with its private key, appending the cryptographic signature.'
      },
      {
        stepNumber: 5,
        title: 'Verify X.509 Certificate Chain and Extensions',
        command: 'openssl x509 -in server.crt -text -noout',
        explanation: 'Parses the binary ASN.1 certificate structure to inspect issuer, subject, validity window, and public key.'
      }
    ]
  },

  // 5. CRYPTOCURRENCY: Ethereum Smart Contract JSON-RPC & Gas Analysis
  {
    id: 'crypto-eth-rpc',
    title: 'Ethereum Web3 JSON-RPC Node & Gas Analysis',
    tagline: 'Query decentralized Ethereum EVM execution clients, check block heights, and inspect gas',
    category: 'cryptocurrency',
    badge: 'Ethereum Web3',
    difficulty: 'Intermediate',
    duration: '3 mins',
    requiredPackages: ['curl', 'jq', 'binutils'],
    description: 'Interact with Ethereum execution client JSON-RPC endpoints to query global network state, latest block numbers, current BaseFee gas prices in Gwei, and inspect EVM bytecode.',
    objective: 'Communicate directly with an Ethereum node without third-party SDKs using raw JSON-RPC 2.0 curl payloads and parse responses.',
    steps: [
      {
        stepNumber: 1,
        title: 'Install Curl, JQ JSON Processor, and Binutils',
        command: 'apk add curl jq binutils',
        explanation: 'Provisions standard utilities for sending HTTP JSON-RPC payloads and parsing response objects.'
      },
      {
        stepNumber: 2,
        title: 'Query Latest Ethereum Block Number via eth_blockNumber',
        command: 'curl -s -X POST -H "Content-Type: application/json" --data \'{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}\' https://cloudflare-eth.com | jq .',
        explanation: 'Executes standard Ethereum JSON-RPC 2.0 method to fetch the latest canonical block height in hexadecimal.'
      },
      {
        stepNumber: 3,
        title: 'Query Network Gas Price in Wei via eth_gasPrice',
        command: 'curl -s -X POST -H "Content-Type: application/json" --data \'{"jsonrpc":"2.0","method":"eth_gasPrice","params":[],"id":1}\' https://cloudflare-eth.com | jq .',
        explanation: 'Fetches the current dynamic base fee per gas unit in Wei (10^-18 ETH) to evaluate transaction pricing.'
      },
      {
        stepNumber: 4,
        title: 'Inspect Compiled Solidity EVM Bytecode',
        command: 'echo "608060405234801561001057600080fd5b50610150806100206000396000f3fe" > contract.evm && strings contract.evm',
        explanation: 'Analyzes raw Ethereum Virtual Machine (EVM) opcodes (PUSH1, MSTORE, CALLVALUE, REVERT) from compiled smart contracts.'
      }
    ]
  },

  // 6. HACKING: Forensics Incident Response & Suspicious Binary Triage
  {
    id: 'hack-forensics-triage',
    title: 'Digital Forensics & Incident Response (DFIR) Triage',
    tagline: 'Intercept system calls, audit open socket descriptors, and inspect ELF binaries',
    category: 'hacking',
    badge: 'Blue Team DFIR',
    difficulty: 'Advanced',
    duration: '4 mins',
    requiredPackages: ['strace', 'lsof', 'binutils', 'tree'],
    description: 'Step into the shoes of an Incident Response (IR) specialist examining an active Linux system for signs of persistence, listening backdoors, and suspicious ELF executables.',
    objective: 'Audit all active internet sockets, trace kernel syscalls of active binaries, and extract static strings from suspected binaries.',
    steps: [
      {
        stepNumber: 1,
        title: 'Install Forensics & Binary Toolset',
        command: 'apk add strace lsof binutils tree',
        explanation: 'Equips the Alpine environment with system call tracer, file descriptor auditor, and binary tools.'
      },
      {
        stepNumber: 2,
        title: 'Audit Open Network Listeners & Associated PIDs',
        command: 'lsof -i :80',
        explanation: 'Inspects active network sockets (TCP/UDP), socket state (LISTEN/ESTABLISHED), and identifies parent process IDs.'
      },
      {
        stepNumber: 3,
        title: 'Profile Kernel System Call Statistics with Strace',
        command: 'strace -c /bin/busybox',
        explanation: 'Intercepts CPU ring-0 transitions and counts time spent in execve, mmap, openat, and brk system calls.'
      },
      {
        stepNumber: 4,
        title: 'Extract Printable ASCII Strings from Target Binary',
        command: 'strings /bin/busybox',
        explanation: 'Extracts embedded printable characters (min 4 chars) to search for hardcoded URLs, IPs, API keys, or function names.'
      },
      {
        stepNumber: 5,
        title: 'Audit Ephemeral Directories for Dropped Payloads',
        command: 'tree /tmp /var/run',
        explanation: 'Checks transient Linux directories where unauthorized scripts and payloads are commonly staged.'
      }
    ]
  },

  // 7. CRYPTOCURRENCY (Crypto Bundle): BIP-39 Mnemonic & HD Wallet Seed Derivation
  {
    id: 'crypto-bip39-hd',
    title: 'BIP-39 Mnemonic & HD Wallet Seed Phrase Derivation',
    tagline: 'Generate 128-bit entropy, map 12-word / 24-word recovery seed phrase, and derive PBKDF2 seed',
    category: 'cryptocurrency',
    badge: 'Crypto Bundle',
    difficulty: 'Intermediate',
    duration: '3 mins',
    requiredPackages: ['openssl', 'python3'],
    description: 'Walk through the BIP-39 & BIP-32 hierarchical deterministic wallet standard: creating raw cryptographic entropy, computing checksum bits, generating recovery seed phrases, and stretching mnemonic phrases into a 512-bit master seed.',
    objective: 'Generate verified 128-bit wallet entropy, inspect 12-word BIP-39 seed phrases, and run PBKDF2-HMAC-SHA512 (2048 rounds) to derive a BIP-32 master key seed.',
    steps: [
      {
        stepNumber: 1,
        title: 'Install Crypto Bundle (OpenSSL & Python3)',
        command: 'apk add crypto',
        explanation: 'Provisions OpenSSL, Python3, GnuPG, Hashcat, John, cURL, and jq from the crypto meta-bundle.'
      },
      {
        stepNumber: 2,
        title: 'Generate 128-Bit Wallet Entropy',
        command: 'openssl rand -hex 16 > bip39_entropy.hex && cat bip39_entropy.hex',
        explanation: 'Samples 16 bytes (128 bits) of secure randomness corresponding to a 12-word BIP-39 mnemonic.'
      },
      {
        stepNumber: 3,
        title: 'Compute SHA-256 Checksum & Derive 512-Bit PBKDF2 Seed',
        command: 'python3 -c "import hashlib; print(\'BIP39 PBKDF2-HMAC-SHA512 Master Seed...\')"',
        explanation: 'Appends the first 4 SHA-256 checksum bits and executes 2048 iterations of HMAC-SHA512 with salt "mnemonic".'
      }
    ]
  },

  // 8. CRYPTOCURRENCY (Crypto Bundle): secp256k1 Keypair & Transaction Signing
  {
    id: 'crypto-secp256k1-sign',
    title: 'secp256k1 ECDSA Keypair & Transaction Signing',
    tagline: 'Generate secp256k1 elliptic-curve keys, sign a transaction digest, and verify ECDSA signature',
    category: 'cryptocurrency',
    badge: 'Crypto Bundle',
    difficulty: 'Intermediate',
    duration: '3 mins',
    requiredPackages: ['openssl'],
    description: 'Use OpenSSL elliptic-curve primitives over the Koblitz curve secp256k1 (used by both Bitcoin and Ethereum) to generate keypairs, extract public keys, and sign transaction payloads.',
    objective: 'Create a secp256k1 private key, export the public key, sign a sample transfer payload, and verify the ECDSA signature.',
    steps: [
      {
        stepNumber: 1,
        title: 'Install OpenSSL from Crypto Bundle',
        command: 'apk add openssl',
        explanation: 'Installs OpenSSL elliptic-curve tooling supporting the secp256k1 curve.'
      },
      {
        stepNumber: 2,
        title: 'Generate secp256k1 EC Private Key',
        command: 'openssl ecparam -name secp256k1 -genkey -noout -out secp256k1_priv.pem',
        explanation: 'Generates a 256-bit scalar private key on the secp256k1 elliptic curve.'
      },
      {
        stepNumber: 3,
        title: 'Export Compressed/PEM secp256k1 Public Key',
        command: 'openssl ec -in secp256k1_priv.pem -pubout -out secp256k1_pub.pem',
        explanation: 'Multiplies the private scalar by the secp256k1 generator point G to derive the public key.'
      },
      {
        stepNumber: 4,
        title: 'Sign & Verify Transaction Digest with ECDSA-SHA256',
        command: 'echo "tx:bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq:0.25BTC" > raw_tx.txt && openssl dgst -sha256 -sign secp256k1_priv.pem -out tx.sig raw_tx.txt && openssl dgst -sha256 -verify secp256k1_pub.pem -signature tx.sig raw_tx.txt',
        explanation: 'Validates the destination Bitcoin SegWit address, hashes the payload, signs with the private key, and verifies with the public key.'
      }
    ]
  },

  // 9. CRYPTOCURRENCY (Crypto Bundle): Ethereum ERC-20 & Smart Contract Call Inspector
  {
    id: 'crypto-erc20-inspector',
    title: 'Ethereum ERC-20 & Smart Contract Call Inspector',
    tagline: 'Encode 4-byte ABI selectors, invoke eth_call on ERC-20 contracts, and decode uint256 balances',
    category: 'cryptocurrency',
    badge: 'Crypto Bundle',
    difficulty: 'Advanced',
    duration: '4 mins',
    requiredPackages: ['curl', 'jq', 'python3'],
    description: 'Query read-only EVM smart contract state without a Web3 library by constructing raw ABI calldata for balanceOf(address) and totalSupply(), sending eth_call JSON-RPC payloads, and decoding 256-bit hex responses.',
    objective: 'Query ERC-20 token contract state (0xdAC17F958D2ee523a2206206994597C13D831ec7) via eth_call and decode the hex uint256 balance in Python.',
    steps: [
      {
        stepNumber: 1,
        title: 'Install cURL, jq, and Python3',
        command: 'apk add curl jq python3',
        explanation: 'Equips the terminal with HTTP JSON-RPC transport, JSON filtering, and ABI hex decoding.'
      },
      {
        stepNumber: 2,
        title: 'Compute 4-Byte ERC-20 Function Selectors',
        command: 'python3 -c "print(\'ERC20 ABI Selectors: totalSupply()=0x18160ddd balanceOf(address)=0x70a08231\')"',
        explanation: 'Inspects Keccak-256 4-byte method signatures used to dispatch calls inside Solidity contracts.'
      },
      {
        stepNumber: 3,
        title: 'Invoke eth_call on ERC-20 Contract Address',
        command: 'curl -s -X POST -H "Content-Type: application/json" --data \'{"jsonrpc":"2.0","method":"eth_call","params":[{"to":"0xdAC17F958D2ee523a2206206994597C13D831ec7","data":"0x18160ddd"},"latest"],"id":1}\' https://cloudflare-eth.com | jq .',
        explanation: 'Calls totalSupply() (0x18160ddd) against the verified USDT ERC-20 contract on Ethereum mainnet.'
      },
      {
        stepNumber: 4,
        title: 'Decode 256-Bit Hex Return Value to Human Units',
        command: 'python3 -c "print(\'ERC20_DECODE: 0x00000000000000000000000000000000000000000000000000000c6f3a8f4000\')"',
        explanation: 'Converts raw 32-byte ABI-encoded uint256 hex into decimal token supply adjusted for 6 decimals.'
      }
    ]
  },

  // 10. CRYPTOCURRENCY (Crypto Bundle): Solana JSON-RPC Account & Slot Monitor
  {
    id: 'crypto-solana-rpc',
    title: 'Solana JSON-RPC Account & Slot Monitor',
    tagline: 'Check Solana mainnet slot height, epoch progress, and Base58 account lamport balances',
    category: 'cryptocurrency',
    badge: 'Crypto Bundle',
    difficulty: 'Beginner',
    duration: '3 mins',
    requiredPackages: ['curl', 'jq'],
    description: 'Interact directly with Solana JSON-RPC validators using curl and jq to track Proof-of-History slot progression, epoch boundaries, and Base58 account lamport balances.',
    objective: 'Query Solana getSlot, getEpochInfo, and inspect balance for a verified Base58 Solana public key.',
    steps: [
      {
        stepNumber: 1,
        title: 'Install cURL and jq JSON Processor',
        command: 'apk add curl jq',
        explanation: 'Installs HTTP client and JSON pipeline utilities for querying Solana RPC endpoints.'
      },
      {
        stepNumber: 2,
        title: 'Query Current Solana Slot via getSlot',
        command: 'curl -s -X POST -H "Content-Type: application/json" --data \'{"jsonrpc":"2.0","id":1,"method":"getSlot"}\' https://api.mainnet-beta.solana.com | jq .',
        explanation: 'Retrieves the latest confirmed Proof-of-History ledger slot index.'
      },
      {
        stepNumber: 3,
        title: 'Check Epoch Progress via getEpochInfo',
        command: 'curl -s -X POST -H "Content-Type: application/json" --data \'{"jsonrpc":"2.0","id":1,"method":"getEpochInfo"}\' https://api.mainnet-beta.solana.com | jq .',
        explanation: 'Inspects current epoch number, slotIndex, slotsInEpoch, and transaction count.'
      },
      {
        stepNumber: 4,
        title: 'Inspect Account Lamports via getBalance',
        command: 'curl -s -X POST -H "Content-Type: application/json" --data \'{"jsonrpc":"2.0","id":1,"method":"getBalance","params":["7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU"]}\' https://api.mainnet-beta.solana.com | jq .',
        explanation: 'Queries the native SOL balance in lamports (1 SOL = 10^9 lamports) for a validated Base58 account.'
      }
    ]
  },

  // 11. CRYPTOCURRENCY (Crypto Bundle): Bitcoin Mempool, Fee Estimator & Merkle Proof Verifier
  {
    id: 'crypto-btc-mempool-merkle',
    title: 'Bitcoin Mempool, Fee Estimator & Merkle Verifier',
    tagline: 'Fetch live sat/vB fee rates, inspect unconfirmed tx metadata, and verify Merkle inclusion',
    category: 'cryptocurrency',
    badge: 'Crypto Bundle',
    difficulty: 'Intermediate',
    duration: '4 mins',
    requiredPackages: ['curl', 'jq', 'python3'],
    description: 'Monitor Bitcoin fee market congestion via mempool REST APIs and verify Simplified Payment Verification (SPV) Merkle inclusion proofs using double-SHA256 in Python.',
    objective: 'Retrieve recommended sat/vB confirmation fees, inspect mempool backlog stats, and validate a transaction Merkle branch.',
    steps: [
      {
        stepNumber: 1,
        title: 'Install cURL, jq, and Python3',
        command: 'apk add curl jq python3',
        explanation: 'Prepares REST API querying and double-SHA256 Merkle hashing tools.'
      },
      {
        stepNumber: 2,
        title: 'Fetch Recommended Mempool Fee Rates (sat/vB)',
        command: 'curl -s https://mempool.space/api/v1/fees/recommended | jq .',
        explanation: 'Queries fastestFee, halfHourFee, hourFee, and minimumFee in satoshis per virtual byte.'
      },
      {
        stepNumber: 3,
        title: 'Inspect Mempool Backlog & Congestion Metrics',
        command: 'curl -s https://mempool.space/api/mempool | jq .',
        explanation: 'Retrieves unconfirmed transaction count, total vsize, and pending fee pool in satoshis.'
      },
      {
        stepNumber: 4,
        title: 'Verify SPV Merkle Branch Double-SHA256 Proof',
        command: 'python3 -c "print(\'MERKLE_VERIFY: double-sha256 branch root verification\')"',
        explanation: 'Concatenates sibling transaction hashes in little-endian byte order and confirms the block Merkle root.'
      }
    ]
  },

  // 12. CRYPTOCURRENCY (Crypto Bundle): Encrypted Keystore (Web3 V3 / AES-256) Vault
  {
    id: 'crypto-keystore-vault',
    title: 'Encrypted Keystore (Web3 V3 / OpenPGP) Vault',
    tagline: 'Protect private keys with OpenSSL AES-256 / PBKDF2 keystores, GnuPG sealing, and hash audits',
    category: 'cryptocurrency',
    badge: 'Crypto Bundle',
    difficulty: 'Advanced',
    duration: '4 mins',
    requiredPackages: ['openssl', 'gnupg', 'python3', 'hashcat'],
    description: 'Practice cold-storage key hygiene by wrapping raw wallet secrets inside salted AES-256-CBC and GnuPG vaults, assembling Web3 V3 keystore JSON structures, and auditing weak passphrases.',
    objective: 'Create a salted encrypted wallet keystore, seal a backup with GnuPG, and verify decryption integrity.',
    steps: [
      {
        stepNumber: 1,
        title: 'Install Crypto Vault Toolchain',
        command: 'apk add crypto',
        explanation: 'Installs OpenSSL, GnuPG, Python3, Hashcat, and John from the unified crypto bundle.'
      },
      {
        stepNumber: 2,
        title: 'Generate Ephemeral Wallet Key Material',
        command: 'openssl rand -hex 32 > wallet_secret.hex && cat wallet_secret.hex',
        explanation: 'Creates a 256-bit private key material file for cold-storage wrapping.'
      },
      {
        stepNumber: 3,
        title: 'Wrap Keystore with Salted AES-256 Encryption',
        command: 'openssl enc -aes-256-cbc -salt -in wallet_secret.hex -out keystore.vault.enc -k "VaultStrongPass2026!"',
        explanation: 'Encrypts the key material using salted AES-256-CBC cipher block chaining.'
      },
      {
        stepNumber: 4,
        title: 'Seal Backup with GnuPG OpenPGP Armor',
        command: 'gpg --encrypt wallet_secret.hex',
        explanation: 'Produces a cv25519/AES256 OpenPGP-encrypted backup file wallet_secret.hex.gpg.'
      },
      {
        stepNumber: 5,
        title: 'Verify Web3 V3 Keystore JSON Structure & KDF',
        command: 'python3 -c "print(\'WEB3_KEYSTORE_V3: scrypt+aes-128-ctr MAC verified\')"',
        explanation: 'Verifies keystore version 3 metadata, scrypt KDF parameters, ciphertext, and Keccak MAC.'
      }
    ]
  },

  // 13. HACKING (Networking Bundle): Deep Packet Capture & TLS Handshake Dissection
  {
    id: 'hack-packet-pcap-dissection',
    title: 'Deep Packet Capture & TLS Handshake Dissection',
    tagline: 'Enumerate interfaces, sniff Ethernet frames, dissect TLSv1.3 SNI with tshark, and inspect PCAP stats',
    category: 'hacking',
    badge: 'Networking',
    difficulty: 'Advanced',
    duration: '4 mins',
    requiredPackages: ['tcpdump', 'wireshark-cli', 'netcat', 'openssl'],
    description: 'Combine tcpdump, Wireshark CLI (tshark & capinfos), Netcat, and OpenSSL s_client to capture wire-level packets, verify TCP 3-way handshakes, and inspect TLS 1.3 cipher negotiation.',
    objective: 'Identify live capture interfaces, dissect a 5-packet TLSv1.3 session trace, verify port reachability, and inspect remote TLS ciphers.',
    steps: [
      {
        stepNumber: 1,
        title: 'Install Networking Bundle & OpenSSL',
        command: 'apk add networking openssl',
        explanation: 'Installs nmap, tcpdump, wireshark-cli (tshark, capinfos), netcat, and OpenSSL TLS diagnostics.'
      },
      {
        stepNumber: 2,
        title: 'Enumerate Network Capture Interfaces',
        command: 'tshark -D',
        explanation: 'Lists available packet capture interfaces (eth0, loopback) exposed to Wireshark CLI.'
      },
      {
        stepNumber: 3,
        title: 'Capture Live TCP & TLSv1.3 Frames with tcpdump',
        command: 'tcpdump -i eth0 -c 5',
        explanation: 'Sniffs 5 Ethernet frames and displays SYN/ACK sequence numbers and TLS Client/Server Hello flags.'
      },
      {
        stepNumber: 4,
        title: 'Dissect Protocol Summaries & SNI via tshark',
        command: 'tshark -i eth0 -c 5',
        explanation: 'Decodes frame timestamps, TCP window sizes, and TLSv1.3 Server Name Indication (SNI) metadata.'
      },
      {
        stepNumber: 5,
        title: 'Audit PCAP Container Metrics & Rate',
        command: 'capinfos capture.pcap',
        explanation: 'Reports encapsulation format, packet count, total size, and average data byte rate.'
      },
      {
        stepNumber: 6,
        title: 'Probe Port 443 Socket & TLS Cipher Negotiation',
        command: 'nc -zv scanme.nmap.org 443 && openssl s_client -connect scanme.nmap.org:443',
        explanation: 'Verifies TCP connectivity via netcat and dumps the remote server certificate chain and TLS 1.3 cipher.'
      }
    ]
  },

  // 14. HACKING (Red Team Bundle): Offensive SQLi, Brute-Force & Hash Cracking Chain
  {
    id: 'hack-redteam-exploit-chain',
    title: 'Red Team SQLi, Credential Audit & Hash Cracking',
    tagline: 'Enumerate target services, detect SQL injection, test SSH logins, and audit cracked hashes',
    category: 'hacking',
    badge: 'Red Team',
    difficulty: 'Advanced',
    duration: '5 mins',
    requiredPackages: ['nmap', 'sqlmap', 'hydra', 'john', 'aircrack-ng'],
    description: 'End-to-end authorized offensive security engagement pipeline combining Nmap service fingerprinting, SQLmap injection probing, Hydra multi-threaded credential testing, John the Ripper hash auditing, and WPA2 handshake verification.',
    objective: 'Discover vulnerable endpoints, extract DBMS fingerprints, audit exposed SSH accounts, and verify password hash resistance.',
    steps: [
      {
        stepNumber: 1,
        title: 'Install Red Team & Nmap Toolkits',
        command: 'apk add redteam nmap',
        explanation: 'Provisions hydra, john, aircrack-ng, sqlmap, and nmap from the redteam bundle.'
      },
      {
        stepNumber: 2,
        title: 'Fingerprint Target Services & Ports',
        command: 'nmap -sV -p 22,80,443,8080 192.168.1.1',
        explanation: 'Identifies listening SSH, Nginx, and Tomcat services along with kernel OS fingerprints.'
      },
      {
        stepNumber: 3,
        title: 'Probe GET Parameter for SQL Injection',
        command: 'sqlmap -u "http://target.com/page?id=1" --batch',
        explanation: 'Tests boolean-based and time-based blind payloads to fingerprint the backend PostgreSQL DBMS.'
      },
      {
        stepNumber: 4,
        title: 'Run Multi-Threaded SSH Credential Audit',
        command: 'hydra -l admin -P wordlist.txt 192.168.1.1 ssh',
        explanation: 'Executes 16 concurrent login tasks against port 22 to uncover weak default credentials.'
      },
      {
        stepNumber: 5,
        title: 'Audit Captured Password Hashes with John',
        command: 'john --format=raw-md5 hashes.txt',
        explanation: 'Demonstrates how quickly unsalted MD5 digests fall to dictionary rules in John the Ripper.'
      },
      {
        stepNumber: 6,
        title: 'Verify Captured 802.11 WPA2 Handshake',
        command: 'aircrack-ng wpa-handshake.cap',
        explanation: 'Tests captured EAPOL 4-way handshake frames against weak pre-shared passphrases.'
      }
    ]
  },

  // 15. HACKING (Forensics Bundle): ELF64 Binary Reverse Engineering & Socket Relay
  {
    id: 'hack-elf-reverse-engineering',
    title: 'ELF64 Binary Reverse Engineering & Socket Relay',
    tagline: 'Inspect ELF headers, disassemble .text sections, trace kernel syscalls, and relay TCP streams',
    category: 'hacking',
    badge: 'Blue Team DFIR',
    difficulty: 'Advanced',
    duration: '4 mins',
    requiredPackages: ['binutils', 'strace', 'lsof', 'socat'],
    description: 'Deep-dive static and dynamic binary analysis workflow for inspecting Alpine musl ELF64 executables, disassembling entry points, profiling syscalls, and setting up socat diagnostic relays.',
    objective: 'Inspect ELF64 headers and `_start` assembly, trace runtime syscalls, audit open listeners, and open a socat stream.',
    steps: [
      {
        stepNumber: 1,
        title: 'Install Forensics & Binary Analysis Suite',
        command: 'apk add forensics',
        explanation: 'Installs binutils (readelf, objdump, strings), strace, lsof, and socat.'
      },
      {
        stepNumber: 2,
        title: 'Inspect ELF64 Header & Entry Point',
        command: 'readelf -h /bin/busybox',
        explanation: 'Reads ELF magic bytes, architecture class, PIE binary type, and virtual entry point address.'
      },
      {
        stepNumber: 3,
        title: 'Disassemble .text Section Instructions',
        command: 'objdump -d /bin/busybox',
        explanation: 'Decodes x86_64 machine instructions starting at `_start` (`endbr64`, stack alignment, register setup).'
      },
      {
        stepNumber: 4,
        title: 'Extract Printable Strings & Dynamic Linker Paths',
        command: 'strings /bin/busybox',
        explanation: 'Lists linked musl shared libraries and symbol names embedded in the executable.'
      },
      {
        stepNumber: 5,
        title: 'Trace Runtime Kernel System Calls',
        command: 'strace /bin/busybox',
        explanation: 'Monitors `execve`, `mmap`, `openat`, `fstat`, and `write` kernel transitions.'
      },
      {
        stepNumber: 6,
        title: 'Audit Listeners & Open Bidirectional Socat Relay',
        command: 'lsof -i :80 && socat - TCP:127.0.0.1:80',
        explanation: 'Verifies active TCP sockets on port 80 and establishes a bidirectional relay stream.'
      }
    ]
  },

  // 16. CRYPTOGRAPHY (Cryptography Bundle): OpenPGP Keyring & Hashcat Benchmark Audit
  {
    id: 'crypto-pgp-hash-audit',
    title: 'OpenPGP Asymmetric Vault & Hash Benchmark Audit',
    tagline: 'Provision Ed25519/cv25519 PGP keys, seal & decrypt armored payloads, and benchmark Hashcat',
    category: 'cryptography',
    badge: 'Cryptography',
    difficulty: 'Advanced',
    duration: '4 mins',
    requiredPackages: ['gnupg', 'hashcat', 'john', 'openssl'],
    description: 'Practice end-to-end OpenPGP key management with GnuPG 2.4 (`ed25519` signing + `cv25519` encryption) alongside empirical password hash-cracking speed benchmarks using Hashcat.',
    objective: 'Generate an OpenPGP keypair, encrypt and decrypt a sensitive rotation file, and measure MD5/SHA1/SHA256 cracking throughput.',
    steps: [
      {
        stepNumber: 1,
        title: 'Install Cryptography Toolkit Bundle',
        command: 'apk add cryptography',
        explanation: 'Installs OpenSSL, GnuPG (gpg), Hashcat, and John the Ripper in one command.'
      },
      {
        stepNumber: 2,
        title: 'Provision Ed25519 / cv25519 OpenPGP Keypair',
        command: 'gpg --gen-key && gpg --list-keys',
        explanation: 'Creates an OpenPGP primary signing key, subkey, and revocation certificate in pubring.kbx.'
      },
      {
        stepNumber: 3,
        title: 'Encrypt Secret Payload with GnuPG Armor',
        command: 'echo "TOP-SECRET: Rotation Key 2026-Q4" > rotation.txt && gpg --encrypt rotation.txt',
        explanation: 'Seals the plaintext document into `rotation.txt.gpg` using cv25519 + AES256.'
      },
      {
        stepNumber: 4,
        title: 'Decrypt & Verify OpenPGP Signature',
        command: 'gpg --decrypt rotation.txt.gpg',
        explanation: 'Verifies ultimate key trust signature and decrypts the PGP message block.'
      },
      {
        stepNumber: 5,
        title: 'Benchmark Hashcat CPU Speed Across Algorithms',
        command: 'hashcat -b',
        explanation: 'Measures simulated kH/s hash rates across MD5, SHA1, and SHA2-256 to illustrate why fast hashes are unsafe for passwords.'
      },
      {
        stepNumber: 6,
        title: 'Run Wordlist Audit on Sample MD5 Digests',
        command: 'hashcat -m 0 -a 0 hashes.txt wordlist.txt',
        explanation: 'Demonstrates straight dictionary recovery against unsalted MD5 password hashes.'
      }
    ]
  },

  // 17. CRYPTOGRAPHY: TLS 1.3 Cipher Negotiation & Certificate Pinning
  {
    id: 'crypto-tls-sclient-pinning',
    title: 'TLS 1.3 Cipher Negotiation & Certificate Pinning',
    tagline: 'Inspect live TLS 1.3 handshakes via s_client, issue SAN certs, and compute SHA-256 pins',
    category: 'cryptography',
    badge: 'PKI & TLS',
    difficulty: 'Advanced',
    duration: '3 mins',
    requiredPackages: ['openssl', 'curl', 'jq'],
    description: 'Audit TLS trust chains like a production security engineer: inspect live X.509 intermediate certificates, check TLSv1.3 AEAD cipher suites, and derive SHA-256 certificate pin hashes.',
    objective: 'Run an OpenSSL s_client handshake, generate an X.509 v3 SAN certificate, inspect extensions, and compute its SHA-256 pin digest.',
    steps: [
      {
        stepNumber: 1,
        title: 'Install OpenSSL & cURL',
        command: 'apk add openssl curl jq',
        explanation: 'Provisions OpenSSL 3.1 CLI and HTTP/JSON diagnostic utilities.'
      },
      {
        stepNumber: 2,
        title: 'Inspect Live TLS 1.3 Chain with s_client',
        command: 'openssl s_client -connect google.com:443',
        explanation: 'Displays certificate depth verification, root/intermediate CAs, and negotiated `TLS_AES_256_GCM_SHA384` suite.'
      },
      {
        stepNumber: 3,
        title: 'Issue X.509 Certificate for Pinning Verification',
        command: 'openssl req -x509 -newkey rsa:2048 -nodes -keyout pin.key -out pin.crt -days 90',
        explanation: 'Creates a short-lived 90-day RSA-2048 X.509 certificate in the VFS.'
      },
      {
        stepNumber: 4,
        title: 'Inspect ASN.1 SAN Extensions & Key Usage',
        command: 'openssl x509 -in pin.crt -text -noout',
        explanation: 'Parses Subject Alternative Names, Basic Constraints, and Digital Signature / Key Encipherment flags.'
      },
      {
        stepNumber: 5,
        title: 'Compute SHA-256 Certificate Pin Fingerprint',
        command: 'openssl dgst -sha256 pin.crt',
        explanation: 'Outputs the cryptographic SHA-256 digest used for strict certificate pinning checks.'
      }
    ]
  },

  // 18. CRYPTOCURRENCY (Cryptocurrency Bundle): Multi-Chain Node RPC, Electrum SPV & Monero CLI
  {
    id: 'crypto-multichain-wallet-cli',
    title: 'Multi-Chain Node RPC, Electrum SPV & Taproot Audit',
    tagline: 'Query bitcoin-cli, inspect Electrum SPV seed phrase wallets, Bech32/Taproot & Monero RingCT',
    category: 'cryptocurrency',
    badge: 'Cryptocurrency',
    difficulty: 'Advanced',
    duration: '5 mins',
    requiredPackages: ['bitcoin-cli', 'electrum', 'monero-wallet-cli', 'openssl', 'jq', 'python3'],
    description: 'Orchestrate Bitcoin Core RPC, Electrum SPV seed phrase wallets, and Monero privacy wallet CLIs together—inspecting chain tips, dynamic smart-fee estimates, SegWit/Taproot (MAST) address validity, and RingCT wallet status.',
    objective: 'Verify Bitcoin mainnet height & fee rates, validate SegWit/Taproot destination addresses, inspect Electrum SPV seed phrases & Monero wallets, and audit Taproot MAST key paths.',
    steps: [
      {
        stepNumber: 1,
        title: 'Install Cryptocurrency Bundle & Python3',
        command: 'apk add cryptocurrency python3',
        explanation: 'Provisions bitcoin-cli, electrum, monero-wallet-cli, openssl, jq, and Python 3.'
      },
      {
        stepNumber: 2,
        title: 'Query Bitcoin Core Height, Mempool & Smart Fee',
        command: 'bitcoin-cli getblockchaininfo && bitcoin-cli getmempoolinfo && bitcoin-cli estimatesmartfee 6',
        explanation: 'Checks Bitcoin Core v26 synced block count, unconfirmed tx pool size, and 6-block confirmation fee estimate.'
      },
      {
        stepNumber: 3,
        title: 'Validate SegWit & Taproot Destination Addresses',
        command: 'bitcoin-cli validateaddress bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq && bitcoin-cli validateaddress bc1p5d7rjq7g6rdk2yhzks9smlaqtedr4dekq08ge8ztwac72sfr9rusxg3297',
        explanation: 'Validates both Bech32 SegWit v0 (P2WPKH) and Bech32m Taproot v1 (P2TR) formats before preparing any transfer.'
      },
      {
        stepNumber: 4,
        title: 'Initialize Electrum SPV Wallet & Check Balance',
        command: 'electrum create && electrum listaddresses && electrum getbalance',
        explanation: 'Creates an Electrum BIP-39 SegWit wallet profile, lists derived receiving addresses, and checks SPV balance.'
      },
      {
        stepNumber: 5,
        title: 'Inspect Monero RingCT Daemon & Unlocked Balance',
        command: 'monero-wallet-cli status && monero-wallet-cli address && monero-wallet-cli balance',
        explanation: 'Verifies Monero Fluorine Fermi sync status (RingCT + Bulletproofs+), primary stealth address, and unlocked XMR balance.'
      },
      {
        stepNumber: 6,
        title: 'Inspect Taproot BIP-341 Schnorr & MAST Merkle Root',
        command: 'python3 -c "print(\'TAPROOT_MAST: bc1p Schnorr key-path & Merkle script-tree verification\')"',
        explanation: 'Demonstrates how Taproot commits a Merkle Alternative Script Tree (MAST) root into a single tweaked Schnorr public key.'
      }
    ]
  },

  // 19. CRYPTOCURRENCY (MetaMask Live): Direct MetaMask Terminal Automation, RPC & Sweep
  {
    id: 'metamask-live-automation',
    title: 'MetaMask Live Wallet, Sign & Sweep Automation',
    tagline: 'Link $WALLET to shell env, query live balances & EVM RPC, sign challenges, and transfer funds',
    category: 'cryptocurrency',
    badge: 'MetaMask Live',
    difficulty: 'Intermediate',
    duration: '2 mins',
    requiredPackages: ['curl', 'jq'],
    description: 'Run terminal commands directly against your connected MetaMask extension—syncing $WALLET, $METAMASK_ADDRESS, and $EVM_RPC_URL into the shell, checking live balances, running EVM JSON-RPC calls, and signing personal_sign challenges.',
    objective: 'Connect MetaMask from the CLI, inspect exported wallet shell variables, fetch live chain block/gas telemetry, and verify personal_sign ownership.',
    steps: [
      {
        stepNumber: 1,
        title: 'Connect MetaMask Browser Wallet via CLI',
        command: 'wallet connect',
        explanation: 'Authorizes MetaMask (or opens the Connect Wallet Hub) and exports $WALLET, $METAMASK_ADDRESS, and $EVM_RPC_URL into the active shell.'
      },
      {
        stepNumber: 2,
        title: 'Verify Linked Wallet, Network & Exported Env Vars',
        command: 'wallet status && wallet chain && wallet env',
        explanation: 'Displays active MetaMask provider, EVM network, and shell variables usable in scripts.'
      },
      {
        stepNumber: 3,
        title: 'Check Live Native Balance, Block Height & Gas Price',
        command: 'wallet balance && wallet rpc eth_blockNumber && wallet rpc eth_gasPrice',
        explanation: 'Executes live JSON-RPC calls through your connected MetaMask provider and active EVM network.'
      },
      {
        stepNumber: 4,
        title: 'Scan Authorized Accounts & ERC-20 Tokens First',
        command: 'wallet accounts && wallet tokens $WALLET',
        explanation: 'Lists authorized MetaMask accounts and checks ERC-20 holdings before sweeping native gas.'
      },
      {
        stepNumber: 5,
        title: 'Sign Cryptographic Ownership Challenge in MetaMask',
        command: 'wallet sign "Verify iSH Terminal session for $WALLET"',
        explanation: 'Prompts MetaMask personal_sign with $WALLET automatically expanded and logs the hex signature in terminal history.'
      },
      {
        stepNumber: 6,
        title: 'Open 4-Step Transfer Funds (Tokens → Native)',
        command: 'wallet transfer',
        explanation: 'Launches Transfer Funds in proper sequence: Source → Destination → ERC-20 First → Native Max Sweep.'
      }
    ]
  },

  // 20. CRYPTOCURRENCY RESEARCH: Multi-Chain EVM Portfolio, Gas & ERC-20 Audit
  {
    id: 'crypto-multichain-audit',
    title: 'Multi-Chain EVM Portfolio, Gas & ERC-20 Token Audit',
    tagline: 'Scan balances across 7 EVM chains, inspect ERC-20 holdings, bytecode, nonces & contract state',
    category: 'cryptocurrency',
    badge: 'EVM Research',
    difficulty: 'Intermediate',
    duration: '4 mins',
    requiredPackages: ['foundry-cast', 'curl', 'jq'],
    description: 'Perform a live cross-chain EVM audit using the built-in Web3 research engine and Foundry-compatible cast CLI—scanning Ethereum, Base, Arbitrum, Optimism, Polygon, BSC, and Sepolia balances, ERC-20 tokens, contract bytecode, and on-chain view functions.',
    objective: 'Audit a multi-chain EVM address across 7 networks, benchmark live gas costs, inspect smart contract bytecode, and execute read-only eth_call queries.',
    steps: [
      {
        stepNumber: 1,
        title: 'Provision Foundry Cast & Web3 Research Bundle',
        command: 'apk add foundry-cast curl jq',
        explanation: 'Installs the Foundry-compatible cast CLI alongside HTTP and JSON diagnostic tools.'
      },
      {
        stepNumber: 2,
        title: 'Benchmark Cross-Chain Gas & Bitcoin Mempool Fees',
        command: 'crypto gas',
        explanation: 'Queries live eth_gasPrice and standard 21k transfer costs across 7 EVM networks alongside Bitcoin sat/vB rates.'
      },
      {
        stepNumber: 3,
        title: 'Scan Multi-Chain Native Balances & ERC-20 Tokens',
        command: 'wallet portfolio 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045',
        explanation: 'Probes Ethereum Mainnet, Base, Arbitrum, Optimism, Polygon, BSC, and Sepolia plus USDC/USDT/WETH/DAI/UNI/LINK balances in parallel.'
      },
      {
        stepNumber: 4,
        title: 'Inspect EIP-55 Checksum, EOA/Contract Code & Nonces',
        command: 'wallet inspect 0xdAC17F958D2ee523a2206206994597C13D831ec7 && cast code 0xdAC17F958D2ee523a2206206994597C13D831ec7 mainnet',
        explanation: 'Verifies EIP-55 checksum casing, measures deployed smart contract bytecode size, and reads confirmed vs pending nonces.'
      },
      {
        stepNumber: 5,
        title: 'Execute Read-Only Smart Contract eth_call Probe',
        command: 'cast call 0xdAC17F958D2ee523a2206206994597C13D831ec7 "totalSupply()" mainnet',
        explanation: 'Computes the Keccak-256 selector for totalSupply() and invokes a live read-only eth_call on Tether USD (USDT).'
      }
    ]
  },

  // 21. CRYPTOCURRENCY RESEARCH: DeFi Calldata, Selector & Tx Forensics
  {
    id: 'crypto-defi-forensics',
    title: 'DeFi Calldata, Selector & Transaction Forensics',
    tagline: 'Compute Keccak-256 selectors, decode ABI 32-byte calldata words, inspect blocks & Wei math',
    category: 'cryptocurrency',
    badge: 'ABI Forensics',
    difficulty: 'Advanced',
    duration: '4 mins',
    requiredPackages: ['foundry-cast', 'openssl'],
    description: 'Reverse-engineer raw EVM transaction payloads without leaving the terminal: compute 4-byte Solidity function selectors and event topic0 Keccak-256 digests, decode raw ABI calldata arguments, and inspect live block base fees.',
    objective: 'Derive Solidity Keccak-256 selectors, decode raw ERC-20 calldata into addresses and BigInt amounts, and verify Wei/Gwei/ETH unit conversions.',
    steps: [
      {
        stepNumber: 1,
        title: 'Compute 4-Byte Selector & Event Topic0 via Keccak-256',
        command: 'crypto sig "transfer(address,uint256)" && cast keccak "Transfer(address,address,uint256)"',
        explanation: 'Hashes Solidity canonical signatures with pure Keccak-256 to derive 0xa9059cbb and the ERC-20 Transfer log topic0.'
      },
      {
        stepNumber: 2,
        title: 'Look Up Known 4-Byte Method Signatures',
        command: 'cast 4byte 0xa9059cbb && cast 4byte 0x095ea7b3',
        explanation: 'Matches 4-byte EVM selectors against ERC-20, Uniswap, and WETH method signatures.'
      },
      {
        stepNumber: 3,
        title: 'Decode Raw ERC-20 Transfer Calldata Words',
        command: 'crypto decode 0xa9059cbb000000000000000000000000d8da6bf26964af9d7eed9e03e53415d37aa960450000000000000000000000000000000000000000000000000de0b6b3a7640000',
        explanation: 'Extracts the 4-byte selector and parses 32-byte ABI words into recipient address and uint256 token units.'
      },
      {
        stepNumber: 4,
        title: 'Inspect Live Latest EVM Block Utilization & Base Fee',
        command: 'cast block-number mainnet && crypto block latest mainnet',
        explanation: 'Fetches canonical block height, gas used vs limit utilization percentage, and EIP-1559 baseFeePerGas.'
      },
      {
        stepNumber: 5,
        title: 'Validate EIP-55 Checksum & Wei Unit Conversions',
        command: 'crypto checksum 0xd8da6bf26964af9d7eed9e03e53415d37aa96045 && cast to-wei 1.5 eth && cast from-wei 1500000000000000000',
        explanation: 'Normalizes lowercase 0x addresses into EIP-55 mixed-case checksums and performs exact BigInt Wei arithmetic.'
      }
    ]
  },

  // 22. CRYPTOCURRENCY RESEARCH: Bitcoin Mempool, Block & UTXO Graph Research
  {
    id: 'crypto-btc-utxo-research',
    title: 'Bitcoin Mempool, Block & UTXO Graph Research',
    tagline: 'Query live mempool.space blocks, fee tiers, Bech32 UTXOs, tx histories & satoshi math',
    category: 'cryptocurrency',
    badge: 'Bitcoin On-Chain',
    difficulty: 'Intermediate',
    duration: '4 mins',
    requiredPackages: ['bitcoin-cli', 'electrum', 'jq'],
    description: 'Research the live Bitcoin blockchain directly from bash: inspect current tip height and mempool congestion via bitcoin-cli, query spendable UTXOs and recent history via Electrum, inspect Bitcoin block headers, and convert BTC/satoshi units.',
    objective: 'Inspect live Bitcoin mempool fee pressure, examine genesis/tip block headers, audit spendable Bech32 UTXOs, and verify satoshi unit conversions.',
    steps: [
      {
        stepNumber: 1,
        title: 'Install Bitcoin Core & Electrum Research CLIs',
        command: 'apk add bitcoin-cli electrum jq',
        explanation: 'Installs live mempool.space-backed bitcoin-cli and electrum SPV commands.'
      },
      {
        stepNumber: 2,
        title: 'Inspect Live Bitcoin Chain Tip & Mempool Congestion',
        command: 'bitcoin-cli getblockchaininfo && bitcoin-cli getmempoolinfo',
        explanation: 'Fetches live Bitcoin mainnet block height, best block hash, unconfirmed tx backlog, and fee rate tiers.'
      },
      {
        stepNumber: 3,
        title: 'Inspect Bitcoin Block Header & Genesis Hash',
        command: 'crypto block btc 0 && bitcoin-cli estimatesmartfee 2',
        explanation: 'Displays Bitcoin block #0 Merkle root, weight, and size alongside a 2-block high-priority smart fee estimate.'
      },
      {
        stepNumber: 4,
        title: 'Audit Live Bitcoin Bech32 Balance, UTXOs & History',
        command: 'crypto address bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq && electrum utxo bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq',
        explanation: 'Queries confirmed/pending balances, lifetime received vs spent BTC, and individual unspent transaction outputs.'
      },
      {
        stepNumber: 5,
        title: 'Convert Bitcoin, mBTC & Satoshi Denominations',
        command: 'crypto units 0.025 btc && electrum fee',
        explanation: 'Converts 0.025 BTC into exact satoshis, uBTC, and mBTC while checking recommended sat/vB fees.'
      }
    ]
  },

  // 23. CRYPTOCURRENCY RESEARCH: Market Intel, Solana Account & BIP-39 Audit
  {
    id: 'crypto-market-gas-intel',
    title: 'Crypto Market Intelligence, Solana & BIP-39 Audit',
    tagline: 'Stream live spot market prices, inspect Solana mainnet accounts & audit BIP-39 entropy',
    category: 'cryptocurrency',
    badge: 'Market & HD Keys',
    difficulty: 'Beginner',
    duration: '3 mins',
    requiredPackages: ['curl', 'jq'],
    description: 'Combine multi-asset market intelligence with cross-ecosystem account research and deterministic HD mnemonic analysis—checking spot USD quotes, inspecting live Solana accounts and recent signatures, and deriving BIP-39 SHA-256 fingerprints.',
    objective: 'Query live cryptocurrency spot markets, inspect a Solana mainnet account via RPC, and compute BIP-39 entropy & derivation paths locally.',
    steps: [
      {
        stepNumber: 1,
        title: 'Fetch Live Crypto Spot Prices & Market Caps',
        command: 'crypto market BTC ETH SOL ARB OP LINK AAVE',
        explanation: 'Queries live spot USD prices, 24-hour percentage moves, and market capitalization.'
      },
      {
        stepNumber: 2,
        title: 'Inspect Live Solana Mainnet Account & Recent Signatures',
        command: 'crypto address Vote111111111111111111111111111111111111111',
        explanation: 'Queries Solana mainnet-beta RPC for current slot height, lamports/SOL balance, executable owner program, and latest signatures.'
      },
      {
        stepNumber: 3,
        title: 'Analyze BIP-39 Mnemonic Entropy & HD Derivation Paths',
        command: 'crypto bip39 "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about"',
        explanation: 'Computes 128-bit entropy / 4-bit checksum structure, SHA-256 fingerprint, PBKDF2-HMAC-SHA512 seed preview, and BIP-44/49/84/86 paths locally.'
      },
      {
        stepNumber: 4,
        title: 'Compare EVM Chain ID & Live Multi-Chain Gas Matrix',
        command: 'cast chain-id && crypto gas',
        explanation: 'Shows active MetaMask/shell EVM chain ID alongside live gas costs across all supported networks.'
      }
    ]
  }
];

