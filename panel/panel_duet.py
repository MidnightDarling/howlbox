"""Claude Duet in the shapes the page draws: the channel a reply was said in, and word that a Project has news."""
import duet

# Marks read what a Project's news `:key` was said after: the earlier news of the same Project.
EARLIER_NEWS = ("update notes set unread=0 where unread and substr(k,1,length(:news))=:news and exists "
                "(select 1 from notes as newest where newest.k=:key and newest.app=notes.app and newest.target=notes.target and newest.at>=notes.at)")


def beside(note, looks):
    """What the page is told of a note of Duet besides its words: where it was said, and whether it only tells of news.

    `looks` holds what the user gave each channel and Project, as `duet.looks` finds it. What they gave none has none.
    """
    news = note.key.startswith(duet.NEWS)
    return {"channel": {**looks.get(note.target, {}), **({"project": True} if news else {})}, "news": news}


def newest_news(replies):
    """`replies`, newest first, with one line for each Project that has news: the newest. An earlier one says nothing more."""
    told, kept = set(), []
    for item in replies:
        if item.get("news") and item["thread"] in told:
            continue
        if item.get("news"):
            told.add(item["thread"])
        kept.append(item)
    return kept
