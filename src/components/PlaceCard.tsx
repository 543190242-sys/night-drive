"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Clock, MapPin, Navigation, Eye } from "lucide-react";
import type { RecommendItem } from "@/app/api/recommend/types";

type Props = {
  item: RecommendItem;
  index: number;
  detailHref: string;
  navigationHref: string;
};

export function PlaceCard({ item, index, detailHref, navigationHref }: Props) {
  const distanceLabel = `${item.distanceKm} km`;
  const durationLabel = `约 ${item.driveMinutes} 分钟`;
  const reasonText =
    item.reasons.length > 0 ? item.reasons.slice(0, 3).join("；") : "—";

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.15, duration: 0.4 }}
      className="glass-card p-4 neon-glow-cyan transition-shadow duration-500 hover:shadow-[var(--shadow-neon-magenta)]"
    >
      <div className="mb-2 flex items-start justify-between">
        <h3 className="font-display text-lg font-semibold text-foreground">
          {item.name}
        </h3>
      </div>

      <div className="mb-2 flex items-center gap-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-1">
          <MapPin size={12} className="text-primary" />
          {distanceLabel}
        </span>
        <span className="flex items-center gap-1">
          <Clock size={12} className="text-neon-purple" />
          {durationLabel}
        </span>
      </div>

      <p className="mb-2 text-xs text-muted-foreground">{item.address}</p>

      <div className="mb-3 flex flex-wrap gap-1.5">
        {item.tags.slice(0, 6).map((tag) => (
          <span
            key={tag}
            className="rounded-full border border-primary/20 bg-primary/5 px-2.5 py-0.5 text-[10px] text-primary"
          >
            {tag}
          </span>
        ))}
      </div>

      <p className="mb-4 text-sm leading-relaxed text-muted-foreground">{reasonText}</p>

      <div className="flex gap-2">
        <Link
          href={detailHref}
          className="btn-neon flex-1 py-2 text-sm"
        >
          <Eye size={14} />
          详情
        </Link>
        <a
          href={navigationHref}
          target="_blank"
          rel="noreferrer"
          className="btn-neon-solid flex-1 py-2 text-sm"
        >
          <Navigation size={14} />
          导航
        </a>
      </div>
    </motion.div>
  );
}
