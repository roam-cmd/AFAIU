export type TopicIconKey =
  | "monitor"
  | "server"
  | "database"
  | "shield"
  | "lock"
  | "key"
  | "cloud"
  | "terminal"
  | "box"
  | "cart"
  | "wallet"
  | "tag"
  | "refresh"
  | "git-branch"
  | "layers"
  | "cpu"
  | "globe"
  | "file"
  | "check"
  | "zap"
  | "clock"
  | "bell"
  | "users"
  | "code";

const ALIAS_MAP: Record<string, TopicIconKey> = {
  monitor: "monitor",
  browser: "monitor",
  frontend: "monitor",
  client: "monitor",
  ui: "monitor",
  screen: "monitor",
  server: "server",
  backend: "server",
  api: "server",
  database: "database",
  db: "database",
  storage: "database",
  postgres: "database",
  sqlite: "database",
  sql: "database",
  shield: "shield",
  security: "shield",
  firewall: "shield",
  lock: "lock",
  auth: "lock",
  key: "key",
  token: "key",
  jwt: "key",
  cloud: "cloud",
  aws: "cloud",
  terminal: "terminal",
  cli: "terminal",
  bash: "terminal",
  box: "box",
  package: "box",
  inventory: "box",
  container: "box",
  docker: "box",
  cart: "cart",
  "shopping-cart": "cart",
  wallet: "wallet",
  payment: "wallet",
  billing: "wallet",
  tag: "tag",
  discount: "tag",
  refresh: "refresh",
  "refresh-cw": "refresh",
  sync: "refresh",
  state: "refresh",
  "git-branch": "git-branch",
  git: "git-branch",
  layers: "layers",
  cpu: "cpu",
  process: "cpu",
  globe: "globe",
  dns: "globe",
  cdn: "globe",
  network: "globe",
  file: "file",
  "file-text": "file",
  check: "check",
  zap: "zap",
  clock: "clock",
  timer: "clock",
  bell: "bell",
  notif: "bell",
  users: "users",
  user: "users",
  code: "code",
};

/**
 * Resolves either an explicit icon name or infers the best-fitting Lucide icon
 * from card/node title keywords so existing lessons & plain-text pastes get icons automatically.
 */
export function resolveTopicIconKey(
  explicitIcon?: string,
  fallbackText?: string
): TopicIconKey {
  if (explicitIcon) {
    const cleaned = explicitIcon.trim().toLowerCase();
    if (cleaned in ALIAS_MAP) {
      return ALIAS_MAP[cleaned];
    }
  }

  const text = (fallbackText ?? "").toLowerCase();
  if (/\b(browser|frontend|react|client|ui|screen|mobile|app)\b/.test(text)) {
    return "monitor";
  }
  if (/\b(database|db|postgres|postgresql|sqlite|sql|redis|session storage|storage|table|schema)\b/.test(text)) {
    return "database";
  }
  if (/\b(backend|server|fastapi|express|nginx|uvicorn|endpoint|proxy|alb)\b/.test(text)) {
    return "server";
  }
  if (/\b(cart|checkout|basket)\b/.test(text)) {
    return "cart";
  }
  if (/\b(payment|pay|wallet|stripe|billing|charge|spend|budget|invoice)\b/.test(text)) {
    return "wallet";
  }
  if (/\b(discount|coupon|promo|tag|price|label)\b/.test(text)) {
    return "tag";
  }
  if (/\b(inventory|package|container|docker|ecr|ghcr|image|box|stock)\b/.test(text)) {
    return "box";
  }
  if (/\b(state|sync|refresh|retry|loop|cycle|recurring|transition|fallback)\b/.test(text)) {
    return "refresh";
  }
  if (/\b(firewall|ufw|security|owasp|guard|protection|defense|xss|csrf|sql injection)\b/.test(text)) {
    return "shield";
  }
  if (/\b(key|jwt|token|secret|byok|keystore|pbkdf2|bcrypt|hash)\b/.test(text)) {
    return "key";
  }
  if (/\b(lock|encrypt|aes|rsa|permission|chmod|rbac|private)\b/.test(text)) {
    return "lock";
  }
  if (/\b(cloud|aws|ec2|s3|render|neon|supabase|backblaze|vps|vpc)\b/.test(text)) {
    return "cloud";
  }
  if (/\b(terminal|cli|bash|shell|command|ssh|curl|linux|systemd)\b/.test(text)) {
    return "terminal";
  }
  if (/\b(git|branch|ci\/cd|github|pipeline|merge|deploy)\b/.test(text)) {
    return "git-branch";
  }
  if (/\b(dns|cdn|http|https|url|domain|rtt|latency|web|tls)\b/.test(text)) {
    return "globe";
  }
  if (/\b(cpu|ram|memory|process|worker|performance|kernel)\b/.test(text)) {
    return "cpu";
  }
  if (/\b(timer|time|timezone|date|schedule|48h|reminder|cron)\b/.test(text)) {
    return "clock";
  }
  if (/\b(notif|notification|alert|alarm)\b/.test(text)) {
    return "bell";
  }
  if (/\b(user|account|role|team|applicant|employee)\b/.test(text)) {
    return "users";
  }
  if (/\b(test|pytest|vitest|playwright|verify|check|validation|valid)\b/.test(text)) {
    return "check";
  }
  if (/\b(json|markdown|ics|file|log|notes|document)\b/.test(text)) {
    return "file";
  }
  if (/\b(fast|instant|ota|flash|quick|speed)\b/.test(text)) {
    return "zap";
  }
  return "layers";
}
