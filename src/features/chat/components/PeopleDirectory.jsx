import { useCallback, useEffect, useRef, useState } from "react";
import { Box, Button, ButtonBase, Chip, Typography } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { useChat } from "../hooks";
import ChatAvatar from "./ChatAvatar";
import ConnectionButton from "./ConnectionButton";
import { PeopleSkeleton } from "./Skeletons";

/** Waits until the value stops changing for `ms` (search box → query). */
function useDebounced(value, ms = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

function PersonCard({ profile, onConnect, onViewProfile }) {
  const theme = useTheme();
  const skills = (profile.skills || []).slice(0, 3);
  return (
    <Box
      sx={{
        p: 1.8,
        borderRadius: 3,
        border: `1px solid ${theme.palette.divider}`,
        background: theme.palette.custom?.cardGradient || theme.palette.background.paper,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        textAlign: "center",
        gap: 0.6,
        minWidth: 0,
      }}
    >
      <ButtonBase
        onClick={() => onViewProfile(profile)}
        aria-label={`View ${profile.name}'s profile`}
        sx={{
          borderRadius: "50%",
          "&.Mui-focusVisible": { outline: `2px solid ${theme.palette.primary.main}`, outlineOffset: 2 },
        }}
      >
        <ChatAvatar profile={profile} size={58} />
      </ButtonBase>
      <Typography noWrap sx={{ fontWeight: 800, fontSize: "0.95rem", maxWidth: "100%", mt: 0.4 }}>
        {profile.name}
      </Typography>
      <Typography
        variant="body2"
        sx={{
          color: "text.secondary",
          fontSize: "0.78rem",
          minHeight: "2.4em",
          display: "-webkit-box",
          WebkitLineClamp: 2,
          WebkitBoxOrient: "vertical",
          overflow: "hidden",
        }}
      >
        {profile.headline || `@${profile.username || ""}`}
      </Typography>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5, justifyContent: "center", minHeight: 24 }}>
        {skills.map((s) => (
          <Chip key={s} label={s} size="small" sx={{ fontSize: "0.68rem", height: 22, fontWeight: 600 }} />
        ))}
      </Box>
      <Box sx={{ width: "100%", mt: "auto", pt: 0.8 }}>
        <ConnectionButton profile={profile} onConnect={onConnect} />
      </Box>
    </Box>
  );
}

/** People tab: a grid of user cards, 20 per page, searchable by name. */
export default function PeopleDirectory({ search = "", onConnect, onViewProfile }) {
  const chat = useChat();
  const { core, addProfiles, uid, isBlocked } = chat;
  const term = useDebounced(search.trim(), 300);
  const [people, setPeople] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestRef = useRef(0);

  const load = useCallback(
    async (reset) => {
      if (!core) return;
      const ticket = ++requestRef.current;
      setLoading(true);
      setError("");
      try {
        const page = await core.fetchDirectoryPage({ search: term, cursor: reset ? null : cursor });
        if (ticket !== requestRef.current) return; // a newer search started
        addProfiles(page.users);
        setPeople((prev) => (reset ? page.users : [...prev, ...page.users]));
        setCursor(page.cursor);
        setHasMore(page.hasMore);
      } catch (err) {
        if (ticket !== requestRef.current) return;
        console.error(err);
        setError("Couldn't load people. Check your connection and try again.");
      } finally {
        if (ticket === requestRef.current) setLoading(false);
      }
    },
    [core, term, cursor, addProfiles]
  );

  // New search → first page.
  useEffect(() => {
    load(true);
    // load depends on cursor; only the search term should restart the list
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [core, term]);

  // Load the next page when the bottom comes into view.
  const sentinelRef = useRef(null);
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore || loading) return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) load(false);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loading, load]);

  const visible = people.filter((p) => p.id !== uid && !isBlocked(p.id));

  return (
    <Box sx={{ p: { xs: 1.5, sm: 2 } }}>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))",
          gap: 1.5,
        }}
      >
        {visible.map((p) => (
          <PersonCard key={p.id} profile={p} onConnect={onConnect} onViewProfile={onViewProfile} />
        ))}
        {loading && <PeopleSkeleton cards={people.length ? 3 : 6} />}
      </Box>

      {!loading && !error && visible.length === 0 && (
        <Box sx={{ textAlign: "center", py: 6 }}>
          <Typography sx={{ fontWeight: 700 }}>{term ? "No users match that name" : "No one else is here yet"}</Typography>
          {!term && (
            <Typography variant="body2" sx={{ color: "text.secondary", mt: 0.5 }}>
              Members appear here once the admin allows chat for them.
            </Typography>
          )}
        </Box>
      )}

      {error && (
        <Box sx={{ textAlign: "center", py: 3 }}>
          <Typography variant="body2" sx={{ color: "error.main", mb: 1 }}>
            {error}
          </Typography>
          <Button onClick={() => load(!people.length)} sx={{ textTransform: "none", fontWeight: 700 }}>
            Try again
          </Button>
        </Box>
      )}

      {hasMore && !loading && !error && (
        <Box ref={sentinelRef} sx={{ textAlign: "center", pt: 2 }}>
          <Button onClick={() => load(false)} sx={{ textTransform: "none", fontWeight: 700 }}>
            Load more
          </Button>
        </Box>
      )}
    </Box>
  );
}
