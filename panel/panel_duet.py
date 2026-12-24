"""Claude Duet in the shapes the page draws: the channel a reply was said in, and word that a Project has news."""
import duet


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
