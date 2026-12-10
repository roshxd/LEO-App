"""
Builds the LEO assessment item bank (Report Section 4.2.1 and 5.3 Step 1).

420 items, each tagged with activity type, difficulty band and age group:
    letter recognition   60   confusable groups b d p q, m w, n u
    word reading        140   Dolch sight words and CVC word families
    spelling            100
    sentence reading     70   4 to 8 words, built from the same bands
    word ordering        50

Band 1 = ages 6-7, band 2 = ages 8-9, band 3 = ages 10-12.
Writes the same JSON to backend/data and frontend/src/data.

Run:  python tools/build_item_bank.py
"""
import json
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
random.seed(42)

AGE_GROUP = {1: "6-7", 2: "8-9", 3: "10-12"}

PICTURES = {
    "cat": "🐱", "dog": "🐶", "sun": "☀️", "bed": "🛏️", "pig": "🐷", "hat": "👒", "cup": "☕", "bus": "🚌",
    "map": "🗺️", "pen": "🖊️", "box": "📦", "fox": "🦊", "hen": "🐔", "bat": "🦇", "rat": "🐀", "jam": "🍓",
    "log": "🪵", "net": "🥅", "web": "🕸️", "bag": "👜", "top": "🔝", "van": "🚐", "leg": "🦵", "nut": "🥜",
    "pot": "🍲", "red": "🔴", "six": "6️⃣", "ten": "🔟", "bun": "🍞", "mop": "🧹", "pup": "🐕", "yak": "🐂",
    "ship": "🚢", "fish": "🐟", "frog": "🐸", "duck": "🦆", "drum": "🥁", "chip": "🍟", "shop": "🏪", "tree": "🌳",
    "cake": "🎂", "kite": "🪁", "boat": "⛵", "rain": "🌧️", "moon": "🌙", "star": "⭐", "bird": "🐦", "hand": "✋",
    "milk": "🥛", "desk": "🪑", "lamp": "💡", "bell": "🔔", "flag": "🚩", "swim": "🏊", "crab": "🦀", "sock": "🧦",
    "ring": "💍", "jump": "🤸", "train": "🚆", "sheep": "🐑", "bread": "🍞", "queen": "👑", "brick": "🧱",
    "dress": "👗", "plant": "🪴", "doll": "🪆", "pond": "🦆", "house": "🏠", "horse": "🐴", "phone": "📱",
    "laugh": "😂", "garden": "🌻", "pencil": "✏️", "rabbit": "🐰", "window": "🪟", "bridge": "🌉", "dragon": "🐉",
    "thumb": "👍", "knife": "🔪", "write": "✍️", "light": "💡", "night": "🌃", "school": "🏫", "monkey": "🐵",
    "basket": "🧺", "bubble": "🫧", "ladder": "🪜", "doctor": "🧑‍⚕️", "kitchen": "🍳", "picture": "🖼️",
    "island": "🏝️", "people": "👥", "friend": "🤝", "bicycle": "🚲", "elephant": "🐘", "umbrella": "☂️",
    "butterfly": "🦋", "dinosaur": "🦕", "rocket": "🚀", "tiger": "🐯", "candle": "🕯️", "turtle": "🐢",
    "guitar": "🎸", "flower": "🌸", "orange": "🍊", "banana": "🍌", "mango": "🥭", "penguin": "🐧",
    "teacher": "🧑‍🏫", "pumpkin": "🎃", "giraffe": "🦒", "octopus": "🐙", "snail": "🐌", "clock": "🕐",
    "spoon": "🥄", "chair": "🪑", "shell": "🐚", "cloud": "☁️", "snake": "🐍", "bike": "🚲", "bus stop": "🚏",
}

# ---------------------------------------------------------------- words
WORDS = {
    1: ["cat", "dog", "sun", "bed", "pig", "hat", "cup", "bus", "map", "pen", "box", "fox", "hen", "bat",
        "rat", "jam", "log", "net", "web", "bag", "top", "van", "leg", "nut", "pot", "red", "six", "ten",
        "bun", "mop", "pup", "dig", "big", "sit", "hop", "nap", "was", "saw", "on", "no", "the", "and",
        "see", "look", "said", "go", "up", "my", "can", "is", "it", "you"],
    2: ["ship", "fish", "frog", "duck", "drum", "chip", "shop", "tree", "cake", "kite", "boat", "rain",
        "moon", "star", "bird", "hand", "milk", "desk", "lamp", "bell", "flag", "swim", "crab", "sock",
        "ring", "jump", "train", "sheep", "bread", "queen", "brick", "dress", "plant", "doll", "snail",
        "clock", "spoon", "chair", "shell", "cloud", "snake", "want", "went", "were", "where", "down",
        "then", "when", "from", "they"],
    3: ["house", "horse", "phone", "laugh", "garden", "pencil", "rabbit", "window", "bridge", "dragon",
        "thumb", "knife", "write", "light", "night", "school", "monkey", "basket", "bubble", "ladder",
        "doctor", "kitchen", "picture", "island", "people", "friend", "bicycle", "elephant", "umbrella",
        "butterfly", "dinosaur", "because", "through", "thought", "question", "different", "beautiful",
        "rocket"],
}

SPELLING = {
    1: ["cat", "dog", "sun", "bed", "pig", "hat", "cup", "bus", "pen", "box", "fox", "hen", "red", "big",
        "ten", "six", "top", "van", "map", "jam", "web", "nut", "mud", "log", "bat", "dig", "zip", "sit",
        "bag", "pot"],
    2: ["ship", "fish", "frog", "duck", "drum", "shop", "tree", "cake", "kite", "boat", "rain", "moon",
        "star", "bird", "hand", "milk", "bell", "flag", "swim", "crab", "sock", "ring", "jump", "train",
        "sheep", "plant", "chair", "shell", "cloud", "snake", "clock", "spoon", "queen", "dress", "bread"],
    3: ["phone", "house", "horse", "laugh", "garden", "pencil", "rabbit", "window", "bridge", "dragon",
        "thumb", "knife", "write", "light", "night", "school", "monkey", "basket", "bubble", "ladder",
        "doctor", "kitchen", "picture", "friend", "people", "tiger", "candle", "turtle", "flower", "orange",
        "banana", "penguin", "teacher", "pumpkin", "giraffe"],
}

SENTENCES = {
    1: ["The cat sat on a mat", "I can see a red bus", "The pig is big", "My dog can run",
        "A hen is in the box", "The sun is up", "I like my red hat", "The fox ran to the den",
        "I can hop and sit", "Look at the big bag", "The pup is in bed", "I see a bat",
        "Mum has a pen", "The bun is hot", "Dad can dig a pit", "The cup is on the bed",
        "A rat sat on a log", "My van is red", "The nut is in the pot", "I can go up",
        "The cat and dog nap", "Ten pigs ran"],
    2: ["The dog ran to the park", "A frog sat on the log", "The ship is on the sea",
        "I want to swim in the pond", "The bird is in the tree", "We had cake at the party",
        "The duck went down the hill", "She can play the drum", "The moon is very bright",
        "They went to the shop", "A crab is on the sand", "I put milk in my cup",
        "The sheep are in the field", "My kite can fly high", "The train was very fast",
        "Where is my red sock", "The snail is very slow", "We sat on the chair",
        "Then the rain came down", "The queen had a ring", "I can see a star",
        "The fish swam in the pond", "He rang the bell", "When will the boat come"],
    3: ["The rabbit ran across the garden", "My friend has a new bicycle",
        "The doctor came to our house", "An elephant has a long trunk",
        "I left my pencil in the kitchen", "The monkey climbed the tall tree",
        "We walked over the old bridge", "The dragon flew through the night sky",
        "Please open the window for some light", "The butterfly sat on a purple flower",
        "Grandma laughed at my funny picture", "The people waited for the school bus",
        "I took my umbrella because it rained", "The dinosaur bones are in the museum",
        "My teacher asked a different question", "The rocket went up into space",
        "We packed a basket for the picnic", "The tiger slept under a big tree",
        "She knows how to write her name", "The giraffe is taller than the house",
        "Our class planted a pumpkin in the garden", "The penguin slid down the ice",
        "I brushed my teeth and went to bed", "The turtle walked slowly to the water"],
}

ORDERING = {
    1: ["I like my cat", "The sun is hot", "I see a dog", "My hat is red", "The pig can run",
        "I can hop", "We like jam", "The bus is big", "Dad has a pen", "The cup is blue",
        "I am six", "A fox can run", "My bed is soft", "The hen is fat", "I see the moon", "Mum can sing"],
    2: ["I like to swim", "The frog can jump", "We went to the shop", "My kite is blue",
        "The bird can sing", "She has a doll", "The boat is on the sea", "I want some milk",
        "The duck is in the pond", "They play in the park", "The cake is very sweet",
        "My dog likes to run", "The train is very long", "He rang the bell", "We can see a star",
        "The sheep are white", "I put on my sock"],
    3: ["The rabbit ran into the garden", "My friend rides a bicycle", "The doctor is very kind",
        "I left my pencil at school", "The monkey ate a banana", "We crossed the old bridge",
        "The elephant drank some water", "Please close the kitchen window", "The butterfly has pretty wings",
        "My teacher reads us a story", "The rocket flew into space", "The tiger is sleeping now",
        "I opened my new umbrella", "The penguin swam very fast", "Our garden has many flowers",
        "The giraffe has a long neck", "She wrote a letter to grandma"],
}

LETTER_SETS = {
    "b": "bdpq", "d": "bdpq", "p": "bdpq", "q": "bdpq",
    "m": "mwnu", "w": "mwnu", "n": "nuhm", "u": "nuvw",
}


def letter_items():
    items = []
    targets = list(LETTER_SETS)
    count = 0
    for band in (1, 2, 3):
        for k in range(20):
            target = targets[(k + band) % len(targets)]
            pool = list(LETTER_SETS[target])
            n = 3 if band == 1 else 4
            opts = [target] + random.sample([c for c in pool if c != target], n - 1)
            random.shuffle(opts)
            count += 1
            items.append({
                "id": f"L{count:03d}", "type": "letter", "domain": "letter", "level": "basic",
                "band": band, "age_group": AGE_GROUP[band], "target": target, "options": opts,
                "prompt": f"Tap the letter {target}", "skill": "Letter orientation",
            })
    return items


def word_items():
    items, count = [], 0
    for band, words in WORDS.items():
        for w in words:
            count += 1
            items.append({
                "id": f"W{count:03d}", "type": "word", "domain": "word", "level": "basic",
                "band": band, "age_group": AGE_GROUP[band], "target": w,
                "picture": PICTURES.get(w), "prompt": "Tap the mic and read the word!",
                "skill": "Decoding, sounds",
            })
    return items


def spelling_items():
    items, count = [], 0
    for band, words in SPELLING.items():
        for w in words:
            count += 1
            items.append({
                "id": f"S{count:03d}", "type": "spelling", "domain": "spelling", "level": "intermediate",
                "band": band, "age_group": AGE_GROUP[band], "target": w,
                "prompt": "Listen and type the word", "skill": "Encoding",
            })
    return items


def sentence_items():
    items, count = [], 0
    for band, sentences in SENTENCES.items():
        for s in sentences:
            count += 1
            items.append({
                "id": f"R{count:03d}", "type": "sentence", "domain": "sentence", "level": "intermediate",
                "band": band, "age_group": AGE_GROUP[band], "target": s,
                "prompt": "Tap the mic and read the sentence", "skill": "Fluency, accuracy",
            })
    return items


def ordering_items():
    items, count = [], 0
    for band, sentences in ORDERING.items():
        for s in sentences:
            words = s.split()
            shuffled = words[:]
            while shuffled == words:
                random.shuffle(shuffled)
            count += 1
            items.append({
                "id": f"O{count:03d}", "type": "ordering", "domain": "sentence", "level": "intermediate",
                "band": band, "age_group": AGE_GROUP[band], "target": s, "words": shuffled,
                "prompt": "Put the words in the right order", "skill": "Sequencing",
            })
    return items


def main():
    bank = letter_items() + word_items() + spelling_items() + sentence_items() + ordering_items()
    counts = {}
    for it in bank:
        counts[it["type"]] = counts.get(it["type"], 0) + 1
    print("items:", len(bank), counts)
    payload = json.dumps({"version": 1, "count": len(bank), "items": bank}, ensure_ascii=False, indent=1)
    for target in (ROOT / "backend" / "data" / "item_bank.json",
                   ROOT / "frontend" / "src" / "data" / "item_bank.json"):
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(payload, encoding="utf-8")
        print("wrote", target.relative_to(ROOT))


if __name__ == "__main__":
    main()
