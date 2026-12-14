import { ApkBundle } from '../types';

export const APK_BUNDLES: ApkBundle[] = [
  {
    id: 'cyber-recon',
    name: 'Network Recon & Auditing',
    tagline: 'Host discovery, port mapping, raw packet sniffing, and DNS reconnaissance',
    category: 'cybersecurity',
    icon: 'ShieldAlert',
    badge: 'Red Team',
    packages: ['nmap', 'tcpdump', 'whois', 'netcat', 'curl'],
    description: 'Essential toolset for network discovery, scanning open ports, sniffing Ethernet traffic, and querying domain registries.',
    sampleCommands: [
      { cmd: 'nmap -sV scanme.nmap.org', desc: 'Port & service version scan' },
      { cmd: 'tcpdump -i eth0 -c 5', desc: 'Capture 5 live network packets' },
      { cmd: 'whois example.com', desc: 'Domain registrar & ASN lookup' },
      { cmd: 'nc -zv scanme.nmap.org 80', desc: 'Zero-I/O port probe' }
    ]
  },
  {
    id: 'networking',
    name: 'networking',
    tagline: 'Port scanning (nmap), packet capture (tcpdump), protocol dissection (tshark), and netcat',
    category: 'cybersecurity',
    icon: 'Network',
    badge: 'Networking',
    packages: ['nmap', 'tcpdump', 'wireshark-cli', 'netcat'],
    description: 'Essential Alpine networking and traffic diagnostics bundle combining Nmap service discovery, tcpdump capture, Wireshark CLI (tshark / capinfos) protocol inspection, and Netcat TCP/UDP probing.',
    sampleCommands: [
      { cmd: 'nmap -sV scanme.nmap.org', desc: 'Scan ports & service versions' },
      { cmd: 'tcpdump -i eth0 -c 5', desc: 'Capture 5 live network frames' },
      { cmd: 'tshark -i eth0 -c 5', desc: 'Dissect traffic with Wireshark CLI' },
      { cmd: 'nc -zv scanme.nmap.org 80', desc: 'Probe TCP port connectivity' }
    ]
  },
  {
    id: 'web-pentest',
    name: 'Web Application Pentesting',
    tagline: 'Web server security assessment, SQL injection testing, and SSL/TLS diagnostics',
    category: 'cybersecurity',
    icon: 'Terminal',
    badge: 'AppSec',
    packages: ['nikto', 'sqlmap', 'curl', 'openssl'],
    description: 'Identify web server misconfigurations, outdated software, dangerous HTTP methods, SSL ciphers, and SQL injection flaws.',
    sampleCommands: [
      { cmd: 'nikto -h scanme.nmap.org', desc: 'Scan web server vulnerabilities' },
      { cmd: 'sqlmap -u "http://target.com/page?id=1" --batch', desc: 'Automated SQLi detector' },
      { cmd: 'openssl s_client -connect google.com:443', desc: 'Inspect SSL/TLS certificate chain' }
    ]
  },
  {
    id: 'redteam',
    name: 'redteam',
    tagline: 'Core penetration testing toolkit: Hydra brute-forcer, John, Aircrack-ng, and SQLmap',
    category: 'cybersecurity',
    icon: 'Flame',
    badge: 'Red Team',
    packages: ['hydra', 'john', 'aircrack-ng', 'sqlmap'],
    description: 'Comprehensive red team exploitation and auditing bundle combining Hydra network credential testing, John the Ripper hash cracking, Aircrack-ng wireless auditing, and SQLmap automated SQL injection detection.',
    sampleCommands: [
      { cmd: 'hydra -l admin -P wordlist.txt 192.168.1.1 ssh', desc: 'Brute-force SSH login credentials' },
      { cmd: 'john --format=raw-md5 hashes.txt', desc: 'Crack MD5 password hashes' },
      { cmd: 'aircrack-ng wpa-handshake.cap', desc: 'Audit captured WPA2 handshake' },
      { cmd: 'sqlmap -u "http://target.com/page?id=1" --batch', desc: 'Automated SQL injection scan' }
    ]
  },
  {
    id: 'redteam-cracking',
    name: 'Offensive Exploitation & Cracking',
    tagline: 'Multi-threaded password brute-forcing, hash recovery, and 802.11 WiFi audits',
    category: 'cybersecurity',
    icon: 'Zap',
    badge: 'Offensive',
    packages: ['hydra', 'john', 'aircrack-ng'],
    description: 'High-speed network login cracker, dictionary attack runner, and wireless WPA2 handshake capture verification.',
    sampleCommands: [
      { cmd: 'hydra -l admin -P wordlist.txt 192.168.1.1 ssh', desc: 'Brute-force SSH service' },
      { cmd: 'john --format=raw-md5 hashes.txt', desc: 'Crack MD5 password hashes' },
      { cmd: 'aircrack-ng wpa-handshake.cap', desc: 'Audit captured WPA2 handshake' }
    ]
  },
  {
    id: 'cryptography',
    name: 'cryptography',
    tagline: 'OpenSSL PKI/ciphers, GnuPG OpenPGP encryption & signing, Hashcat, and John the Ripper',
    category: 'cybersecurity',
    icon: 'Lock',
    badge: 'Cryptography',
    packages: ['openssl', 'gnupg', 'hashcat', 'john'],
    description: 'Complete cryptographic operations and password hash auditing toolkit combining OpenSSL TLS/cipher utilities, GnuPG (gpg) asymmetric keyring encryption, Hashcat recovery, and John the Ripper.',
    sampleCommands: [
      { cmd: 'openssl rand -hex 32', desc: 'Generate 256-bit cryptographic entropy' },
      { cmd: 'gpg --list-keys', desc: 'Inspect GnuPG keyring & fingerprints' },
      { cmd: 'hashcat -m 0 -a 0 hashes.txt wordlist.txt', desc: 'Audit MD5 hashes with Hashcat' },
      { cmd: 'john --format=raw-md5 hashes.txt', desc: 'Run John the Ripper hash audit' }
    ]
  },
  {
    id: 'cryptocurrency',
    name: 'cryptocurrency',
    tagline: 'Bitcoin Core RPC (bitcoin-cli), Electrum SPV, Monero CLI, Foundry cast & live Web3 research',
    category: 'cybersecurity',
    icon: 'Bitcoin',
    badge: 'Cryptocurrency',
    packages: ['bitcoin-cli', 'electrum', 'monero-wallet-cli', 'foundry-cast', 'openssl', 'jq'],
    description: 'Dedicated cryptocurrency CLI & research toolkit combining live mempool.space-backed bitcoin-cli & electrum, Foundry-compatible cast EVM inspection, Monero CLI, OpenSSL secp256k1 primitives, and jq JSON filtering.',
    sampleCommands: [
      { cmd: 'crypto market', desc: 'Live spot USD prices, 24h deltas & market caps' },
      { cmd: 'crypto gas', desc: 'Live EVM Gwei across 7 chains + Bitcoin sat/vB' },
      { cmd: 'bitcoin-cli getblockchaininfo', desc: 'Query live Bitcoin chain height & best hash' },
      { cmd: 'cast sig "transfer(address,uint256)"', desc: 'Compute Keccak-256 4-byte Solidity selector' }
    ]
  },
  {
    id: 'crypto',
    name: 'crypto',
    tagline: 'All-in-one cryptocurrency, Foundry cast, BIP-39/secp256k1, Web3 RPC & mempool intelligence bundle',
    category: 'cybersecurity',
    icon: 'Coins',
    badge: 'Crypto Bundle',
    packages: ['foundry-cast', 'bitcoin-cli', 'electrum', 'openssl', 'gnupg', 'hashcat', 'john', 'python3', 'curl', 'jq'],
    description: 'Complete toolchain powering multi-chain cryptocurrency research: EVM portfolio & ERC-20 token scans, live Bitcoin UTXO/mempool analysis, Solana account inspection, ABI calldata decoding, BIP-39 mnemonic derivation, and encrypted keystore vaults.',
    sampleCommands: [
      { cmd: 'wallet portfolio 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045', desc: 'Scan native & ERC-20 holdings across 7 EVM chains' },
      { cmd: 'crypto address bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq', desc: 'Inspect live Bitcoin Bech32 balance & UTXOs' },
      { cmd: 'cast call 0xdAC17F958D2ee523a2206206994597C13D831ec7 "totalSupply()" mainnet', desc: 'Read on-chain USDT contract supply via eth_call' },
      { cmd: 'crypto bip39 "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about"', desc: 'Audit BIP-39 entropy, SHA-256 fingerprint & HD paths' }
    ]
  },
  {
    id: 'forensics-reverse',
    name: 'Security Forensics & RE',
    tagline: 'System call tracing, open file socket monitoring, and ELF binary inspection',
    category: 'cybersecurity',
    icon: 'Search',
    badge: 'Blue Team',
    packages: ['strace', 'lsof', 'binutils', 'socat'],
    description: 'Investigate running processes, trace low-level kernel system calls, dissect ELF headers, and relay raw network sockets.',
    sampleCommands: [
      { cmd: 'strace -c /bin/busybox', desc: 'Profile kernel syscall statistics' },
      { cmd: 'lsof -i :80', desc: 'Inspect network listeners & PIDs' },
      { cmd: 'strings /bin/busybox', desc: 'Extract printable ASCII strings' },
      { cmd: 'socat - TCP:127.0.0.1:80', desc: 'Two-way network stream relay' }
    ]
  },
  {
    id: 'devops-cloud',
    name: 'DevOps & Cloud Ninja',
    tagline: 'Git version control, tmux multiplexing, JSON filtering, and directory hierarchy',
    category: 'sysadmin',
    icon: 'Cpu',
    badge: 'DevOps',
    packages: ['git', 'tmux', 'jq', 'tree', 'openssh'],
    description: 'Tools for systems engineers managing version control, multi-pane terminal sessions, JSON payloads, and SSH keys.',
    sampleCommands: [
      { cmd: 'tree /etc', desc: 'Display visual tree directory graph' },
      { cmd: 'git status', desc: 'Check git repository state' },
      { cmd: 'tmux', desc: 'Terminal screen multiplexer' },
      { cmd: 'echo \'{"status": "ok", "code": 200}\' | jq .status', desc: 'Parse JSON in pipeline' }
    ]
  },
  {
    id: 'python-cyber',
    name: 'Python Exploit & Scripting Lab',
    tagline: 'Custom exploit scripts, raw socket programming, and SQLite database storage',
    category: 'development',
    icon: 'Code',
    badge: 'Scripting',
    packages: ['python3', 'py3-pip', 'sqlite'],
    description: 'Full Python 3 programming environment with package manager and embedded relational database engine.',
    sampleCommands: [
      { cmd: 'python3 -c "import socket; print(\'Raw sockets ready\')"', desc: 'Test Python socket capability' },
      { cmd: 'python3', desc: 'Launch interactive Python REPL' },
      { cmd: 'sqlite3 test.db ".tables"', desc: 'Query local SQLite database' }
    ]
  },
  {
    id: 'hacker-aesthetic',
    name: 'Hacker Aesthetics & Cyberpunk',
    tagline: 'Classic green Matrix digital rain, banner generators, and retro console toys',
    category: 'fun',
    icon: 'Sparkles',
    badge: 'Retro Toys',
    packages: ['cmatrix', 'figlet', 'cowsay', 'fortune', 'neofetch'],
    description: 'Complete the authentic cyberpunk hacker experience with digital matrix cascade, ASCII art typography, and system banners.',
    sampleCommands: [
      { cmd: 'cmatrix', desc: 'Classic digital phosphor rain' },
      { cmd: 'figlet "CYBER WAR"', desc: 'Large ASCII block banner' },
      { cmd: 'cowsay "System Compromised!"', desc: 'ASCII cow speech balloon' },
      { cmd: 'neofetch', desc: 'Alpine system hardware specs' }
    ]
  }
];

// Meta-package aliases: allows `apk add cybersecurity`, `apk add cryptography`, or `apk add crypto`
export const BUNDLE_ALIASES: Record<string, string[]> = {
  'cybersecurity': ['nmap', 'tcpdump', 'whois', 'netcat', 'nikto', 'openssl'],
  'networking': ['nmap', 'tcpdump', 'wireshark-cli', 'netcat'],
  'cryptography': ['openssl', 'gnupg', 'hashcat', 'john'],
  'cryptocurrency': ['bitcoin-cli', 'electrum', 'monero-wallet-cli', 'foundry-cast', 'openssl', 'jq'],
  'crypto': ['foundry-cast', 'bitcoin-cli', 'electrum', 'openssl', 'gnupg', 'hashcat', 'john', 'python3', 'curl', 'jq'],
  'hacking': ['nmap', 'tcpdump', 'nikto', 'sqlmap', 'hydra', 'aircrack-ng'],
  'pentest': ['nmap', 'nikto', 'sqlmap', 'hydra', 'netcat'],
  'recon': ['nmap', 'tcpdump', 'whois', 'netcat', 'curl'],
  'redteam': ['hydra', 'john', 'aircrack-ng', 'sqlmap'],
  'forensics': ['strace', 'lsof', 'binutils', 'socat'],
  'devops': ['git', 'tmux', 'jq', 'tree', 'openssh'],
  'matrix': ['cmatrix', 'figlet', 'cowsay', 'fortune', 'neofetch'],
  'toys': ['cmatrix', 'figlet', 'cowsay', 'fortune'],
  'netcat-openbsd': ['netcat', 'netcat-openbsd'],
  'netcat-traditional': ['netcat'],
  'openssh-client': ['openssh', 'openssh-client'],
  'openssh-server': ['openssh']
};
