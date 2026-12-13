"use client";

import { useQuery } from "@tanstack/react-query";
import { unreadQuery } from "../../features/notifications/unread";
import { formatCount } from "../../lib/format";
import { useSession } from "../../state/session";
import { Icon } from "../shell/Icon";

/**
 * The notifications bell of the signed-in pages: the unread count, asked for every 60 s while the tab is visible and
 * paused while it is hidden. The link's name carries the count for screen readers.
 */
export function HeaderBell() {
  const { state, store, locale, texts } = useSession();
  const signedIn =
    state.status === "signedIn" &&
    state.me.user.account_state === "active" &&
    store.api !== null;
  const { data: unread = 0 } = useQuery({
    ...unreadQuery(store.api!),
    enabled: signedIn,
  });
  if (!signedIn) return null;
  const t = texts.notifications;
  const count = formatCount(unread, locale);
  return (
    <>
      <a
        className="header-bell"
        href={`/${locale}/messages`}
        aria-label={texts.chat.title}
      >
        <Icon name="chat" />
      </a>
      <a
        className="header-bell"
        href={`/${locale}/notifications`}
        aria-label={
          unread > 0 ? t.bellUnread.replace("{count}", count) : t.bell
        }
      >
        <Icon name="bell" />
        {unread > 0 && (
          <span className="header-bell__count" aria-hidden="true">
            {unread > 99 ? formatCount(99, locale) + "+" : count}
          </span>
        )}
      </a>
    </>
  );
}
