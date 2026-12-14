export type WalletNetwork =
  | 'bitcoin'
  | 'ethereum'
  | 'solana'
  | 'tron'
  | 'litecoin'
  | 'xrp'
  | 'unknown';

export interface WalletValidationResult {
  valid: boolean;
  address: string;
  network: WalletNetwork;
  networkLabel: string;
  format: string;
  reason: string;
}

export interface ScriptWalletValidationSummary {
  hasWalletAddresses: boolean;
  allValid: boolean;
  results: WalletValidationResult[];
  validResults: WalletValidationResult[];
  invalidResults: WalletValidationResult[];
  terminalCommandLabel: string;
  terminalOutput: string;
}

const BASE58_REGEX = /^[1-9A-HJ-NP-Za-km-z]+$/;
const BECH32_CHARSET_REGEX = /^[ac-hj-np-z02-9]+$/;

function isMixedCaseAscii(value: string): boolean {
  return /[a-z]/.test(value) && /[A-Z]/.test(value);
}

/**
 * Validates common blockchain wallet address formats (Bitcoin, Ethereum/EVM,
 * Solana, TRON, Litecoin, and XRP Ledger) with detailed diagnostic feedback.
 */
export function validateWalletAddress(rawAddress: string): WalletValidationResult {
  const address = rawAddress.trim();

  if (!address) {
    return {
      valid: false,
      address: '',
      network: 'unknown',
      networkLabel: 'Unknown',
      format: 'Empty',
      reason: 'Wallet address cannot be empty.'
    };
  }

  if (address.includes('...') || address.includes('…')) {
    return {
      valid: false,
      address,
      network: /^0x/i.test(address) ? 'ethereum' : 'unknown',
      networkLabel: /^0x/i.test(address) ? 'Ethereum / EVM' : 'Shortened Preview',
      format: 'Truncated Preview',
      reason:
        'This looks like a shortened preview address (...). Open your wallet and use the Copy Address button to paste the full address.'
    };
  }

  // 1. Ethereum / EVM (0x + 40 hex chars)
  if (/^0x/i.test(address)) {
    if (address.startsWith('0X')) {
      return {
        valid: false,
        address,
        network: 'ethereum',
        networkLabel: 'Ethereum / EVM',
        format: 'Hex (EVM)',
        reason: 'EVM addresses must begin with lowercase "0x" prefix.'
      };
    }
    if (address.length !== 42) {
      return {
        valid: false,
        address,
        network: 'ethereum',
        networkLabel: 'Ethereum / EVM',
        format: 'Hex (EVM)',
        reason: `Invalid length (${address.length}/42 chars). Expected "0x" followed by 40 hex characters.`
      };
    }
    const hexBody = address.slice(2);
    if (!/^[0-9a-fA-F]{40}$/.test(hexBody)) {
      return {
        valid: false,
        address,
        network: 'ethereum',
        networkLabel: 'Ethereum / EVM',
        format: 'Hex (EVM)',
        reason: 'Contains non-hexadecimal characters (only 0-9 and a-f/A-F allowed).'
      };
    }
    const isMixed = isMixedCaseAscii(hexBody);
    return {
      valid: true,
      address,
      network: 'ethereum',
      networkLabel: 'Ethereum / EVM',
      format: isMixed ? 'EIP-55 Mixed-Case Hex' : 'Hex (20-byte)',
      reason: isMixed
        ? 'Valid 42-char EVM address structure (mixed-case EIP-55 format).'
        : 'Valid 42-char EVM 20-byte hexadecimal address.'
    };
  }

  // 2. Bitcoin Bech32 / Bech32m (bc1... / tb1...)
  if (/^(bc1|tb1)/i.test(address)) {
    if (isMixedCaseAscii(address)) {
      return {
        valid: false,
        address,
        network: 'bitcoin',
        networkLabel: 'Bitcoin',
        format: 'Bech32 / SegWit',
        reason: 'BIP-173 forbids mixed uppercase and lowercase in Bech32 addresses.'
      };
    }
    const lower = address.toLowerCase();
    const isTestnet = lower.startsWith('tb1');
    const hrpRest = lower.slice(3);
    if (hrpRest.length < 2) {
      return {
        valid: false,
        address,
        network: 'bitcoin',
        networkLabel: 'Bitcoin',
        format: 'Bech32',
        reason: 'Truncated Bitcoin Bech32 witness program.'
      };
    }
    const witnessVersion = hrpRest[0];
    const dataPart = hrpRest.slice(1);
    if (!BECH32_CHARSET_REGEX.test(dataPart)) {
      return {
        valid: false,
        address,
        network: 'bitcoin',
        networkLabel: 'Bitcoin',
        format: 'Bech32',
        reason: 'Contains invalid Bech32 characters (digits 1, b, i, o are forbidden).'
      };
    }
    if (witnessVersion === 'q' && (lower.length === 42 || lower.length === 62)) {
      return {
        valid: true,
        address,
        network: 'bitcoin',
        networkLabel: isTestnet ? 'Bitcoin Testnet' : 'Bitcoin',
        format: lower.length === 42 ? 'Bech32 P2WPKH (SegWit v0)' : 'Bech32 P2WSH (SegWit v0)',
        reason: `Valid ${isTestnet ? 'testnet ' : ''}SegWit v0 Bech32 address (${lower.length} chars).`
      };
    }
    if (witnessVersion === 'p' && lower.length === 62) {
      return {
        valid: true,
        address,
        network: 'bitcoin',
        networkLabel: isTestnet ? 'Bitcoin Testnet' : 'Bitcoin',
        format: 'Bech32m P2TR (Taproot v1)',
        reason: `Valid ${isTestnet ? 'testnet ' : ''}Taproot Bech32m address (62 chars).`
      };
    }
    return {
      valid: false,
      address,
      network: 'bitcoin',
      networkLabel: 'Bitcoin',
      format: 'Bech32',
      reason: `Unexpected witness version "${witnessVersion}" or length (${lower.length} chars; expected 42 for P2WPKH or 62 for P2WSH/P2TR).`
    };
  }

  // 3. Litecoin Bech32 (ltc1...)
  if (/^ltc1/i.test(address)) {
    if (isMixedCaseAscii(address)) {
      return {
        valid: false,
        address,
        network: 'litecoin',
        networkLabel: 'Litecoin',
        format: 'Bech32',
        reason: 'Bech32 addresses cannot mix uppercase and lowercase characters.'
      };
    }
    const lower = address.toLowerCase();
    const rest = lower.slice(4);
    if (
      (rest.startsWith('q') || rest.startsWith('p')) &&
      BECH32_CHARSET_REGEX.test(rest.slice(1)) &&
      (lower.length === 43 || lower.length === 63)
    ) {
      return {
        valid: true,
        address,
        network: 'litecoin',
        networkLabel: 'Litecoin',
        format: 'Bech32 (SegWit)',
        reason: `Valid Litecoin Bech32 address (${lower.length} chars).`
      };
    }
    return {
      valid: false,
      address,
      network: 'litecoin',
      networkLabel: 'Litecoin',
      format: 'Bech32',
      reason: 'Invalid Litecoin Bech32 witness format or length.'
    };
  }

  // 4. Bitcoin Legacy P2PKH (1...) & P2SH (3...) & Testnet (m/n/2...)
  if (/^[13]/.test(address) || /^[mn2]/.test(address)) {
    if (!BASE58_REGEX.test(address)) {
      return {
        valid: false,
        address,
        network: 'bitcoin',
        networkLabel: 'Bitcoin',
        format: 'Base58Check',
        reason: 'Contains invalid Base58 characters (0, O, I, l, or symbols are disallowed).'
      };
    }
    if (address.length >= 26 && address.length <= 35) {
      const isMainnet = /^[13]/.test(address);
      const kind =
        address.startsWith('1') || address.startsWith('m') || address.startsWith('n')
          ? 'Base58Check P2PKH (Legacy)'
          : 'Base58Check P2SH';
      return {
        valid: true,
        address,
        network: 'bitcoin',
        networkLabel: isMainnet ? 'Bitcoin' : 'Bitcoin Testnet',
        format: kind,
        reason: `Valid ${isMainnet ? '' : 'testnet '}Bitcoin ${kind} address (${address.length} chars).`
      };
    }
    // Note: 43-44 char Base58 starting with 1 or 3 can be Solana Ed25519 pubkey
    if (/^[13]/.test(address) && address.length >= 36 && address.length <= 44) {
      return {
        valid: true,
        address,
        network: 'solana',
        networkLabel: 'Solana',
        format: 'Base58 Ed25519 Pubkey',
        reason: `Valid Solana Base58 public key (${address.length} chars).`
      };
    }
    return {
      valid: false,
      address,
      network: 'bitcoin',
      networkLabel: 'Bitcoin',
      format: 'Base58Check',
      reason: `Invalid Base58 address length (${address.length} chars; Bitcoin Base58Check requires 26–35 chars).`
    };
  }

  // 5. TRON (T... 34 chars Base58)
  if (address.startsWith('T')) {
    if (!BASE58_REGEX.test(address)) {
      return {
        valid: false,
        address,
        network: 'tron',
        networkLabel: 'TRON',
        format: 'Base58Check (TRC-20)',
        reason: 'Contains invalid Base58 characters (0, O, I, l disallowed).'
      };
    }
    if (address.length === 34) {
      return {
        valid: true,
        address,
        network: 'tron',
        networkLabel: 'TRON',
        format: 'Base58Check (TRC-20)',
        reason: 'Valid 34-char TRON Base58Check address.'
      };
    }
    if (address.length >= 32 && address.length <= 44) {
      return {
        valid: true,
        address,
        network: 'solana',
        networkLabel: 'Solana',
        format: 'Base58 Ed25519 Pubkey',
        reason: `Valid Solana Base58 public key (${address.length} chars).`
      };
    }
    return {
      valid: false,
      address,
      network: 'tron',
      networkLabel: 'TRON',
      format: 'Base58Check',
      reason: `Invalid TRON address length (${address.length}/34 chars).`
    };
  }

  // 6. Litecoin Legacy (L/M)
  if (/^[LM]/.test(address) && address.length >= 26 && address.length <= 34) {
    if (!BASE58_REGEX.test(address)) {
      return {
        valid: false,
        address,
        network: 'litecoin',
        networkLabel: 'Litecoin',
        format: 'Base58Check',
        reason: 'Contains invalid Base58 characters (0, O, I, l disallowed).'
      };
    }
    return {
      valid: true,
      address,
      network: 'litecoin',
      networkLabel: 'Litecoin',
      format: address.startsWith('L') ? 'Base58 P2PKH' : 'Base58 P2SH',
      reason: `Valid Litecoin Base58 address (${address.length} chars).`
    };
  }

  // 7. XRP Ledger (r... 25–35 chars Base58)
  if (address.startsWith('r') && address.length >= 24 && address.length <= 35) {
    if (!BASE58_REGEX.test(address)) {
      return {
        valid: false,
        address,
        network: 'xrp',
        networkLabel: 'XRP Ledger',
        format: 'Base58 Classic',
        reason: 'Contains invalid Base58 characters (0, O, I, l disallowed).'
      };
    }
    if (address.length >= 25) {
      return {
        valid: true,
        address,
        network: 'xrp',
        networkLabel: 'XRP Ledger',
        format: 'Base58 Classic',
        reason: `Valid XRP Ledger classic address (${address.length} chars).`
      };
    }
  }

  // 8. Solana (32–44 chars Base58 Ed25519 public key)
  if (BASE58_REGEX.test(address) && address.length >= 32 && address.length <= 44) {
    return {
      valid: true,
      address,
      network: 'solana',
      networkLabel: 'Solana',
      format: 'Base58 Ed25519 Pubkey',
      reason: `Valid Solana Base58 public key (${address.length} chars).`
    };
  }

  return {
    valid: false,
    address,
    network: 'unknown',
    networkLabel: 'Unrecognized',
    format: 'Invalid',
    reason:
      'Does not match supported wallet formats: Bitcoin (1.../3.../bc1...), Ethereum (0x + 40 hex), Solana (32-44 Base58), TRON (T...), Litecoin (L.../M.../ltc1...), or XRP (r...).'
  };
}

/**
 * Extracts wallet address candidates (valid or malformed) embedded in shell scripts,
 * RPC JSON payloads, environment variable assignments, or CLI flags.
 */
export function extractWalletCandidatesFromScript(script: string): string[] {
  const candidates: string[] = [];
  const seen = new Set<string>();

  const pushCandidate = (token: string | undefined) => {
    if (!token) return;
    const cleaned = token.trim().replace(/^['"`(,[\]{}]+|['"`),;.\]}]+$/g, '');
    if (!cleaned || cleaned.startsWith('$') || cleaned.startsWith('-')) return;
    if (/^https?:\/\//i.test(cleaned) || cleaned.includes('/')) return;
    if (!seen.has(cleaned)) {
      seen.add(cleaned);
      candidates.push(cleaned);
    }
  };

  // A. Explicit wallet/address environment variables (catches even short/invalid values)
  const varAssignRegex =
    /\b(?:WALLET|WALLET_ADDR|WALLET_ADDRESS|ADDR|ADDRESS|BTC_ADDR|ETH_ADDR|SOL_ADDR|RECIPIENT|SENDER|TARGET_ADDR|TO_ADDR|FROM_ADDR)\s*=\s*["']?([^\s"';&|]+)["']?/gi;
  let match: RegExpExecArray | null;
  while ((match = varAssignRegex.exec(script)) !== null) {
    pushCandidate(match[1]);
  }

  // B. Explicit CLI address flags
  const flagRegex =
    /(?:--wallet|--address|--addr|--recipient|--to|--from)\s+["']?([^\s"';&|]+)["']?/gi;
  while ((match = flagRegex.exec(script)) !== null) {
    pushCandidate(match[1]);
  }

  // C. Ethereum / EVM 0x-prefixed address candidates
  // Sections A & B already catch any explicit WALLET=/--to value regardless of length.
  // For passive 0x tokens inside scripts, avoid flagging short chain IDs (e.g. 0xaa36a7),
  // gas/wei numbers (e.g. 0x4a817c800), 4-byte selectors, or 32-byte hashes/calldata.
  // Only inspect tokens near EVM address length (34..44 hex chars) or malformed hex tokens (>=12 chars).
  const evmTokenRegex = /(?:^|[\s"'=:,([{])(0[xX][0-9a-zA-Z_-]{10,})\b/g;
  while ((match = evmTokenRegex.exec(script)) !== null) {
    const token = match[1];
    const body = token.slice(2);
    const isPureHex = /^[0-9a-fA-F]+$/.test(body);
    if (isPureHex) {
      if (body.length < 34 || body.length > 44) continue;
    } else if (body.length < 10) {
      continue;
    }
    pushCandidate(token);
  }

  // D. Bech32 Bitcoin / Litecoin prefixes (bc1..., tb1..., ltc1...)
  const bech32Regex = /\b((?:bc1|tb1|ltc1)[a-zA-Z0-9_-]{5,})\b/gi;
  while ((match = bech32Regex.exec(script)) !== null) {
    pushCandidate(match[1]);
  }

  // E. Standalone Base58-like Bitcoin / TRON / XRP / Solana tokens (skip pure-hex SHA256/bytecode)
  const base58CandidateRegex =
    /\b([13T][a-zA-Z0-9]{24,45}|r[a-zA-Z0-9]{24,34}|[1-9A-HJ-NP-Za-km-z]{43,44})\b/g;
  while ((match = base58CandidateRegex.exec(script)) !== null) {
    const token = match[1];
    // Avoid false positives on 40/64-char raw hex hashes or compiled EVM bytecode
    if (/^[0-9a-fA-F]{32,}$/.test(token)) continue;
    pushCandidate(token);
  }

  return candidates;
}

/**
 * Validates all wallet addresses detected inside a script before execution
 * and builds formatted terminal diagnostic output.
 */
export function validateWalletAddressesInScript(
  script: string,
  explicitAddress?: string
): ScriptWalletValidationSummary {
  const candidates = explicitAddress
    ? [explicitAddress.trim()]
    : extractWalletCandidatesFromScript(script);

  if (candidates.length === 0) {
    return {
      hasWalletAddresses: false,
      allValid: true,
      results: [],
      validResults: [],
      invalidResults: [],
      terminalCommandLabel: '[wallet-check]',
      terminalOutput: ''
    };
  }

  const results = candidates.map(validateWalletAddress);
  const validResults = results.filter(r => r.valid);
  const invalidResults = results.filter(r => !r.valid);
  const allValid = invalidResults.length === 0;

  const lines = results.map(res =>
    res.valid
      ? `[PASS] ${res.networkLabel} (${res.format})\n       Address: ${res.address}\n       Detail : ${res.reason}`
      : `[FAIL] ${res.networkLabel} (${res.format})\n       Address: ${res.address}\n       Reason : ${res.reason}`
  );

  if (!allValid) {
    lines.push(
      '',
      `Blocked script execution: ${invalidResults.length} invalid wallet address format${
        invalidResults.length === 1 ? '' : 's'
      } detected.`
    );
  }

  return {
    hasWalletAddresses: true,
    allValid,
    results,
    validResults,
    invalidResults,
    terminalCommandLabel:
      results.length === 1
        ? `wallet-check "${results[0].address}"`
        : `wallet-check (${results.length} addresses)`,
    terminalOutput: lines.join('\n')
  };
}

export function emitTerminalValidationFeedback(
  command: string,
  output: string,
  isError = false
): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('ish:terminal-feedback', {
      detail: { command, output, isError }
    })
  );
}
