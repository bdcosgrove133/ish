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

// Meta-package aliases: allows `apk add cybersecurity` or `apk add recon` in terminal
export const BUNDLE_ALIASES: Record<string, string[]> = {
  'cybersecurity': ['nmap', 'tcpdump', 'whois', 'netcat', 'nikto', 'openssl'],
  'hacking': ['nmap', 'tcpdump', 'nikto', 'sqlmap', 'hydra', 'aircrack-ng'],
  'pentest': ['nmap', 'nikto', 'sqlmap', 'hydra', 'netcat'],
  'recon': ['nmap', 'tcpdump', 'whois', 'netcat', 'curl'],
  'redteam': ['hydra', 'john', 'aircrack-ng', 'sqlmap'],
  'forensics': ['strace', 'lsof', 'binutils', 'socat'],
  'devops': ['git', 'tmux', 'jq', 'tree', 'openssh'],
  'matrix': ['cmatrix', 'figlet', 'cowsay', 'fortune', 'neofetch'],
  'toys': ['cmatrix', 'figlet', 'cowsay', 'fortune']
};
