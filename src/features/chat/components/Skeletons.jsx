import { Box, Skeleton } from "@mui/material";

/** Placeholder rows while the chat list loads. */
export function ChatListSkeleton({ rows = 6 }) {
  return (
    <Box aria-hidden="true" sx={{ px: 1.5, py: 1 }}>
      {Array.from({ length: rows }).map((_, i) => (
        <Box key={i} sx={{ display: "flex", alignItems: "center", gap: 1.2, py: 1 }}>
          <Skeleton variant="circular" width={42} height={42} />
          <Box sx={{ flex: 1 }}>
            <Skeleton variant="text" width="55%" height={18} />
            <Skeleton variant="text" width="85%" height={16} />
          </Box>
        </Box>
      ))}
    </Box>
  );
}

/** Placeholder bubbles while messages load. */
export function MessagesSkeleton() {
  const widths = ["48%", "62%", "35%", "55%", "42%", "58%"];
  return (
    <Box aria-hidden="true" sx={{ display: "flex", flexDirection: "column", gap: 1.2, p: 2 }}>
      {widths.map((w, i) => (
        <Skeleton
          key={i}
          variant="rounded"
          width={w}
          height={34}
          sx={{ borderRadius: 3, alignSelf: i % 2 ? "flex-end" : "flex-start" }}
        />
      ))}
    </Box>
  );
}

/** Placeholder cards for the people directory. */
export function PeopleSkeleton({ cards = 6 }) {
  return (
    <>
      {Array.from({ length: cards }).map((_, i) => (
        <Box
          key={i}
          aria-hidden="true"
          sx={{ p: 2, borderRadius: 3, border: 1, borderColor: "divider", display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}
        >
          <Skeleton variant="circular" width={56} height={56} />
          <Skeleton variant="text" width="60%" height={20} />
          <Skeleton variant="text" width="80%" height={16} />
          <Skeleton variant="rounded" width="70%" height={30} sx={{ borderRadius: 2, mt: 1 }} />
        </Box>
      ))}
    </>
  );
}
