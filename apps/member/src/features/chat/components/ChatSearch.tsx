import { ChevronDown, ChevronUp, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useI18n } from "@/i18n";
import { memberChatCopy } from "@/i18n/memberChat";
import type { useChatSearch } from "../hooks/useChatSearch";

type ThreadSearch = ReturnType<typeof useChatSearch>;

export function ChatSearchBar({ search }: { search: ThreadSearch }) {
  const { language, t } = useI18n();
  const copy = memberChatCopy[language];
  return (
    <div
      role="search"
      aria-label={t.chat.searchInThreadButton}
      className="chat-search-bar flex min-h-16 shrink-0 items-center gap-1 border-b border-cuw-line bg-white px-3 py-2 sm:min-h-[72px] sm:gap-3 sm:px-6"
    >
      <div className="chat-search-field flex min-w-0 flex-1 items-center rounded-full bg-cuw-surface pl-3.5 text-cuw-secondary">
        <Search aria-hidden className="size-5 shrink-0" />
        <input
          ref={search.input}
          type="search"
          enterKeyHint="search"
          dir="auto"
          autoComplete="off"
          aria-label={copy.searchLoaded}
          placeholder={copy.searchLoaded}
          value={search.query}
          onChange={(event) => search.change(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.keyCode === 229) return;
            if (event.key === "Enter") {
              event.preventDefault();
              search.step(event.shiftKey ? 1 : -1);
            }
          }}
          className="h-11 min-w-0 flex-1 bg-transparent px-2.5 text-base text-cuw-navy placeholder:text-cuw-secondary"
        />
        {search.query && (
          <button
            type="button"
            aria-label={copy.clearSearch}
            className="flex size-11 shrink-0 items-center justify-center rounded-full"
            onClick={() => {
              search.change("");
              search.input.current?.focus();
            }}
          >
            <X aria-hidden className="size-[18px]" />
          </button>
        )}
      </div>
      <button
        type="button"
        className="min-h-11 min-w-11 shrink-0 rounded-lg px-2 text-base font-medium text-cuw-blue"
        onClick={search.close}
      >
        {copy.cancel}
      </button>
    </div>
  );
}

export function ChatSearchResults({
  search,
  hasEarlier,
  earlierError,
  retry,
}: {
  search: ThreadSearch;
  hasEarlier: boolean;
  earlierError: boolean;
  retry: () => void;
}) {
  const { language } = useI18n();
  const copy = memberChatCopy[language];
  return (
    <footer className="chat-search-results flex min-h-14 shrink-0 items-center gap-1 border-t border-cuw-line bg-white px-4 pt-1 pb-[max(.25rem,env(safe-area-inset-bottom))] text-sm text-cuw-secondary sm:px-6">
      <div
        role="status"
        aria-atomic="true"
        className="flex min-w-0 flex-1 items-center gap-2 font-medium tabular-nums"
      >
        {hasEarlier && earlierError ? (
          copy.earlierError
        ) : search.current ? (
          <span>
            {search.index + 1} / {search.matches.size}
          </span>
        ) : hasEarlier ? (
          copy.loadingMessages
        ) : (
          copy.noResults
        )}
        {hasEarlier && !earlierError && <Spinner aria-hidden />}
      </div>
      {hasEarlier && earlierError && (
        <Button variant="link" onClick={retry}>
          {copy.retry}
        </Button>
      )}
      {search.matches.size > 1 && (
        <>
          <Button
            size="icon"
            variant="ghost"
            className="rounded-full text-cuw-blue"
            aria-label={copy.previousMatch}
            title={copy.previousMatch}
            onClick={() => search.step(-1)}
          >
            <ChevronUp className="size-6" aria-hidden />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="rounded-full text-cuw-blue"
            aria-label={copy.nextMatch}
            title={copy.nextMatch}
            onClick={() => search.step(1)}
          >
            <ChevronDown className="size-6" aria-hidden />
          </Button>
        </>
      )}
    </footer>
  );
}
