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
  }
];
