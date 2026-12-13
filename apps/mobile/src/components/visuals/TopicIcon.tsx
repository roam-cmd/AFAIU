import React from "react";
import {
  Bell,
  Box,
  CheckCircle2,
  Clock,
  Cloud,
  Code2,
  Cpu,
  Database,
  FileText,
  GitBranch,
  Globe,
  KeyRound,
  Layers,
  Lock,
  Monitor,
  RefreshCw,
  Server,
  Shield,
  ShoppingCart,
  Tag,
  Terminal,
  Users,
  Wallet,
  Zap,
} from "lucide-react-native";
import { resolveTopicIconKey } from "@/components/visuals/topicIconKey";

interface TopicIconProps {
  icon?: string;
  text?: string;
  size?: number;
  color?: string;
}

export function TopicIcon({
  icon,
  text,
  size = 16,
  color = "#FFFFFF",
}: TopicIconProps) {
  const key = resolveTopicIconKey(icon, text);
  switch (key) {
    case "monitor":
      return <Monitor size={size} color={color} />;
    case "server":
      return <Server size={size} color={color} />;
    case "database":
      return <Database size={size} color={color} />;
    case "shield":
      return <Shield size={size} color={color} />;
    case "lock":
      return <Lock size={size} color={color} />;
    case "key":
      return <KeyRound size={size} color={color} />;
    case "cloud":
      return <Cloud size={size} color={color} />;
    case "terminal":
      return <Terminal size={size} color={color} />;
    case "box":
      return <Box size={size} color={color} />;
    case "cart":
      return <ShoppingCart size={size} color={color} />;
    case "wallet":
      return <Wallet size={size} color={color} />;
    case "tag":
      return <Tag size={size} color={color} />;
    case "refresh":
      return <RefreshCw size={size} color={color} />;
    case "git-branch":
      return <GitBranch size={size} color={color} />;
    case "cpu":
      return <Cpu size={size} color={color} />;
    case "globe":
      return <Globe size={size} color={color} />;
    case "file":
      return <FileText size={size} color={color} />;
    case "check":
      return <CheckCircle2 size={size} color={color} />;
    case "zap":
      return <Zap size={size} color={color} />;
    case "clock":
      return <Clock size={size} color={color} />;
    case "bell":
      return <Bell size={size} color={color} />;
    case "users":
      return <Users size={size} color={color} />;
    case "code":
      return <Code2 size={size} color={color} />;
    case "layers":
    default:
      return <Layers size={size} color={color} />;
  }
}
