/**
 * Deterministic ATS keyword extractor & matcher (zero AI cost).
 * Finds high-signal multi-word technical phrases, acronyms, certifications, and repeated domain
 * terms in a job description, then checks whether each appears in the resume (with synonym awareness).
 */

const KNOWN_PHRASES = [
  "application security",
  "product security",
  "cloud security",
  "network security",
  "penetration testing",
  "red teaming",
  "threat modeling",
  "incident response",
  "vulnerability management",
  "secure coding",
  "security automation",
  "container scanning",
  "dependency scanning",
  "static analysis",
  "dynamic analysis",
  "owasp top 10",
  "owasp api security",
  "pci-dss",
  "soc 2",
  "iso 27001",
  "hipaa",
  "gdpr",
  "oauth 2.0",
  "openid connect",
  "zero trust",
  "active directory",
  "burp suite",
  "github actions",
  "gitlab ci",
  "ci/cd",
  "machine learning",
  "deep learning",
  "large language models",
  "data engineering",
  "distributed systems",
  "system design",
  "rest api",
  "graphql",
  "microservices",
  "kubernetes",
  "docker",
  "terraform",
  "ansible",
  "postgresql",
  "mysql",
  "mongodb",
  "redis",
  "kafka",
  "elasticsearch",
  "typescript",
  "javascript",
  "python",
  "golang",
  "rust",
  "java",
  "c++",
  "c#",
  "node.js",
  "react",
  "next.js",
  "vue",
  "angular",
  "tailwind css",
  "aws",
  "gcp",
  "azure",
  "aws security",
  "semgrep",
  "snyk",
  "trivy",
  "sonarqube",
  "metasploit",
  "wireshark",
  "splunk",
  "datadog",
  "prometheus",
  "grafana",
  "linux",
  "bash",
  "sql",
  "sast",
  "dast",
  "sca",
  "sbom",
  "mtls",
  "tls",
  "sso",
  "saml",
  "rbac",
  "iam",
  "waf",
  "siem",
  "soar",
  "oscp",
  "oswe",
  "osep",
  "cissp",
  "ceh",
  "aws security specialty",
  "aws certified security",
];

/** Canonical alias map: if ANY variant matches the resume, the keyword counts as matched. */
const SYNONYMS: Record<string, string[]> = {
  "ci/cd": ["ci/cd", "cicd", "ci cd", "continuous integration"],
  "node.js": ["node.js", "nodejs", "node js"],
  "next.js": ["next.js", "nextjs", "next js"],
  postgresql: ["postgresql", "postgres", "psql"],
  kubernetes: ["kubernetes", "k8s"],
  "oauth 2.0": ["oauth 2.0", "oauth2", "oauth 2"],
  "pci-dss": ["pci-dss", "pci dss", "pcidss"],
  "soc 2": ["soc 2", "soc2", "soc-2"],
  "rest api": ["rest api", "rest apis", "restful", "rest"],
  golang: ["golang", "go"],
  "penetration testing": ["penetration testing", "pentesting", "pentest", "pen testing"],
  "aws security specialty": ["aws security specialty", "aws certified security - specialty", "aws certified security"],
  "owasp api security": ["owasp api security", "owasp api", "owasp top 10"],
};

const STOPWORDS = new Set([
  "a", "an", "the", "and", "or", "but", "in", "on", "at", "to", "for", "of", "with", "by", "from", "as",
  "is", "are", "was", "were", "be", "been", "being", "have", "has", "had", "do", "does", "did", "will",
  "would", "should", "could", "may", "might", "must", "can", "about", "into", "through", "during", "before",
  "after", "above", "below", "between", "out", "off", "over", "under", "again", "further", "then", "once",
  "here", "there", "when", "where", "why", "how", "all", "any", "both", "each", "few", "more", "most",
  "other", "some", "such", "no", "nor", "not", "only", "own", "same", "so", "than", "too", "very", "you",
  "your", "our", "we", "they", "their", "this", "that", "these", "those", "who", "whom", "which", "what",
  "role", "company", "team", "teams", "work", "working", "experience", "years", "strong", "ability", "skills",
  "requirements", "responsibilities", "qualifications", "preferred", "plus", "including", "using", "across",
  "build", "maintain", "lead", "own", "partner", "support", "clear", "written", "communication", "engineers",
  "engineering", "software", "leadership", "hiring", "join", "help", "hands", "relevant", "such", "based",
  "looking", "seeking", "ideal", "candidate", "equal", "opportunity", "employer", "benefits", "salary",
  "remote", "hybrid", "full", "time", "position", "job", "description", "about", "what", "will", "controls",
  "readiness", "remediation", "infrastructure", "core", "high", "level", "best", "practices", "new", "well",
  "good", "great", "fast", "paced", "environment", "senior", "staff", "principal", "junior", "manager",
]);

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsTerm(haystackLower: string, term: string): boolean {
  const normalized = term.toLowerCase().trim();
  if (!normalized) return false;
  const variants = SYNONYMS[normalized] ?? [normalized];
  return variants.some((v) => {
    const pattern = new RegExp(`(?<![a-z0-9])${escapeRegex(v)}(?![a-z0-9])`, "i");
    return pattern.test(haystackLower);
  });
}

function displayLabel(term: string): string {
  if (/^[a-z0-9]{2,5}$/i.test(term) && /^(aws|gcp|sql|sast|dast|sca|sbom|mtls|tls|sso|saml|rbac|iam|waf|siem|soar|oscp|oswe|osep|cissp|ceh|api|rest|ci\/cd)$/i.test(term)) {
    return term.toUpperCase();
  }
  if (term === "ci/cd") return "CI/CD";
  if (term === "pci-dss") return "PCI-DSS";
  if (term === "soc 2") return "SOC 2";
  if (term === "oauth 2.0") return "OAuth 2.0";
  if (term === "owasp top 10") return "OWASP Top 10";
  if (term === "owasp api security") return "OWASP API Security";
  if (term === "graphql") return "GraphQL";
  if (term === "github actions") return "GitHub Actions";
  if (term === "burp suite") return "Burp Suite";
  if (term === "node.js") return "Node.js";
  if (term === "next.js") return "Next.js";
  if (term === "typescript") return "TypeScript";
  if (term === "javascript") return "JavaScript";
  if (term === "postgresql") return "PostgreSQL";
  if (term === "kubernetes") return "Kubernetes";
  return term.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

/** Extracts up to `maxKeywords` deduplicated, high-signal keywords from a job description. */
export function extractJdKeywords(jobDescription: string, maxKeywords = 24): string[] {
  const jd = jobDescription.replace(/\r\n?/g, "\n").trim();
  if (!jd) return [];
  const jdLower = jd.toLowerCase();

  const picked: string[] = [];
  const seen = new Set<string>();

  const add = (canonical: string, label?: string) => {
    const key = canonical.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    picked.push(label ?? displayLabel(canonical));
  };

  // 1. Known technical phrases & certifications first (longest phrases first to avoid fragment dupes).
  const sortedKnown = [...KNOWN_PHRASES].sort((a, b) => b.length - a.length);
  for (const phrase of sortedKnown) {
    if (containsTerm(jdLower, phrase)) {
      // Skip short sub-terms already covered by a longer matched phrase (e.g. "aws" inside "aws security")
      if (picked.some((existing) => existing.toLowerCase().includes(phrase.toLowerCase()) && existing.length > phrase.length)) {
        continue;
      }
      add(phrase);
    }
  }

  // 2. Acronyms and capitalized technical tokens directly from the JD (e.g., HIPAA, gRPC, Jira, Go).
  const acronymMatches = jd.match(/\b[A-Z][A-Z0-9/+.-]{1,10}\b/g) ?? [];
  for (const token of acronymMatches) {
    const clean = token.replace(/[.,;:]+$/, "");
    const lower = clean.toLowerCase();
    if (clean.length < 2 || STOPWORDS.has(lower) || /^\d+$/.test(clean)) continue;
    if (picked.some((p) => p.toLowerCase().includes(lower))) continue;
    add(lower, clean);
  }

  // 3. Repeated meaningful single words in the JD (>= 2 occurrences) to catch non-tech domains too.
  const freq = new Map<string, number>();
  const words = jdLower.match(/[a-z][a-z0-9+#.-]{2,}/g) ?? [];
  for (const w of words) {
    const clean = w.replace(/\.+$/, "");
    if (clean.length < 3 || STOPWORDS.has(clean)) continue;
    freq.set(clean, (freq.get(clean) ?? 0) + 1);
  }

  const repeated = Array.from(freq.entries())
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1]);

  for (const [word] of repeated) {
    if (picked.length >= maxKeywords) break;
    if (picked.some((p) => p.toLowerCase().includes(word))) continue;
    add(word);
  }

  return picked.slice(0, maxKeywords);
}

export type KeywordMatchResult = {
  matched: string[];
  missing: string[];
  score: number;
};

export function matchKeywords(resumeText: string, jobDescription: string): KeywordMatchResult {
  const keywords = extractJdKeywords(jobDescription);
  if (!keywords.length) return { matched: [], missing: [], score: 100 };

  const resumeLower = resumeText.toLowerCase();
  const matched: string[] = [];
  const missing: string[] = [];

  for (const kw of keywords) {
    if (containsTerm(resumeLower, kw)) matched.push(kw);
    else missing.push(kw);
  }

  const score = Math.round((matched.length / keywords.length) * 100);
  return { matched, missing, score };
}
