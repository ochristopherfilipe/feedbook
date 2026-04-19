import { Bookmark, Heart, MessageCircle, Share2 } from "lucide-react";
import type { ReactNode } from "react";

interface ActionRailProps {
  likes: number;
  comments: number;
  saves: number;
}

export function ActionRail({ likes, comments, saves }: ActionRailProps) {
  return (
    <aside className="action-rail" aria-label="Acoes do livro">
      <Action icon={<Heart size={21} fill="currentColor" />} label={formatMetric(likes)} tone="love" />
      <Action icon={<MessageCircle size={21} />} label={String(comments)} />
      <Action icon={<Bookmark size={21} fill="currentColor" />} label={formatMetric(saves)} />
      <Action icon={<Share2 size={21} />} label="Enviar" />
    </aside>
  );
}

function Action({ icon, label, tone }: { icon: ReactNode; label: string; tone?: "love" }) {
  return (
    <button className={`rail-action ${tone ?? ""}`} type="button">
      <span>{icon}</span>
      <small>{label}</small>
    </button>
  );
}

function formatMetric(value: number) {
  if (value >= 1000) return `${(value / 1000).toFixed(1)}k`;
  return String(value);
}
