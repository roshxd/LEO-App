"""
Word lists and sentence bank for the adaptive engine.

Three kinds of data live here:
  1. Tagged word classes used by the sentence generator (animals, places, verbs ...)
  2. A plain word list used to find real minimal pairs (bad/dad, ship/sip, stop/top)
  3. A bank of natural sentences used for the first (diagnostic) assessment
"""
import re

FUNCTION_WORDS = {
    "the", "a", "an", "to", "in", "on", "and", "is", "of", "at", "it", "he", "she",
    "was", "his", "her", "with", "for", "up", "by", "my", "we", "i", "me", "us",
    "are", "be", "do", "not", "can", "has", "had", "off", "out", "from", "into", "over",
}

# Speech recognisers sometimes add these. They are not reading errors.
FILLERS = {"um", "uh", "er", "erm", "hmm", "ah"}

# ---------------------------------------------------------------- generator slots
ANIMALS = ("dog cat pig duck fish frog bird hen bug fox rat bat cub pup crab sheep goat "
           "cow bee ant chick moth slug snail swan wolf mouse").split()
PEOPLE = "boy girl man dad mom kid king queen chef".split()
SUBJECTS = ANIMALS + PEOPLE

# place -> prepositions that make sense with it
PLACES = {
    "bed": ["on", "in"], "park": ["to", "in"], "shop": ["to", "in"], "pond": ["to", "in"],
    "ship": ["on", "to"], "shed": ["in", "to"], "hill": ["up", "on"], "beach": ["to", "on"],
    "den": ["in", "to"], "nest": ["in"], "box": ["in"], "tent": ["in", "to"], "bus": ["on"],
    "van": ["in"], "boat": ["on", "in"], "barn": ["in", "to"], "farm": ["to", "on"],
    "path": ["on", "up"], "road": ["on"], "dock": ["on", "to"], "bench": ["on"],
    "pool": ["in", "to"], "sand": ["in", "on"], "cave": ["in", "to"], "mud": ["in"],
    "rug": ["on"], "deck": ["on"], "step": ["on"], "bridge": ["on", "to"], "street": ["on"],
}
OBJECTS = ("ball book cup hat bag cake drum kite bell sock bone stick cap pen net jam bun "
           "egg ring rope dish brush coat shell fork plate bike map doll fan mug flag").split()
ADJECTIVES = ("big red sad wet hot quick black small green thin fresh sweet tall soft "
              "dark sharp wild brave kind long thick shy glad pink brown").split()
# Describing things and places (no feelings: "a sad cup" reads oddly)
THING_ADJECTIVES = ("big red wet hot black small green thin fresh sweet tall soft dark sharp long "
                    "thick pink brown").split()
# Only these describe people, so generated sentences never comment on skin colour or body size
PEOPLE_ADJECTIVES = "big small sad glad kind brave tall quick wet shy".split()
VERBS_MOVE = ("ran hid sat hopped jumped dashed crept slept stood rushed rested played "
              "napped skipped trotted marched").split()
VERBS_TAKE = ("got held had dropped grabbed kicked hid packed picked lost found fixed shook "
              "dug licked hugged pushed pulled tossed fetched dragged").split()

# ---------------------------------------------------------------- minimal pair word list
_EXTRA = """
bad dad bed red fed led wed bud mud bag dig big pig wig fig jig bid did lid kid rid hid
bin din pin tin win fin kin bun fun gun nun pun run sun cub rub tub sub hub pub cab dab
jab lab tab nab bob cob job mob rob sob bog dog fog hog jog log cog dot got hot lot not pot
rot cot tot bat cat fat hat mat pat rat sat vat bet get jet let met net pet set wet vet yet
bit fit hit kit lit pit sit wit but cut gut hut nut rut bus pup cup bug dug hug jug mug rug
tug dip hip lip rip sip tip zip nip cap gap lap map nap rap sap tap cop hop mop pop top
pan pen pun ban man men ten tan ton sat set pet put beg bog hit hut mad bid
ship shop shed shell shut shot sheep shin shack fish dish wish rush mush cash dash mash
bash hush sip sop sod chip chop chin chat chick chest much such rich lunch bench chap cap
thin then this that them thick bath math path with moth tick when what whip which wit
duck back sock pack neck kick lock luck rock sick tack suck puck deck peck
stop step stick stem spin spot slip slap flag flat frog trip trap drip drop crab clap snap
snip skip swim plan plum grin grab brag brim glad black back lack blot lot bot clock lock
cap cop fog rag rim lad gab spat pat sat spill pill sill still till sting stung stunk
best bet nest net fast fat lost lot must mut band ban hand had sand sad pond pod bend ben
send tent ten hunt hut went wet jump jum lamp lap camp milk belt bell melt met tilt till
mist miss list lit past pat west wet rest rust dusk duck desk risk wind win wild mild
cape hate made tape cane pane mane kite bite pine ride hide dime note hope robe code cube
tube use cute rate fine wine site plane plan cap hat mad tap can pan kit bit pin rid hid
dim not hop rob cod tub us cut rat fin win sit
jump jumped jumping play played playing help helped kick kicked look looked pull pulled
push pushed walk walked hop hopped skip skipped hug hugged fish fished rest rested pick
picked pack packed lick licked dash dashed rush rushed melt melted fix fixed toss tossed
dogs cats pigs bugs hats cups pens beds bags
was saw on no pot top tip pit net ten gum mug pan nap rat tar star rats pots stop tops spot
bus sub but tub dog god keep peek step pets ward draw wolf flow gab bag tab bat pal lap mad
dam dim mid nit tin now won not ton pin nip pit tip rap par raw war tug gut yam may
car star far jar park dark farm barn arm art for fork corn horn born port sort short storm
her fern term bird girl first dirt shirt fur turn burn hurt curl part cart card
see bee tree feet keep sheep green deep seed weed need sea tea eat beat meat seat read leaf
team bean boat coat goat road toad soap loaf rain tail mail sail paid wait train day play
say way may hay tray moon soon food pool cool zoo too book look cook good wood foot out
loud cloud house mouse shout cow now how down town owl boil coin oil soil boy toy joy paw
draw new few chew grew pie tie lie
high light night right sight fight might bright catch match patch fetch itch edge bridge badge
form from slit silt barn bran
car cart bar bark star start for fort ten tent bun bunt wit
"""

SENTENCE_BANK = [
    "The dog ran to the park.", "A big bug sat on the bed.", "Dad had a red cap.",
    "The pig dug in the mud.", "Bob put the doll in the box.", "The duck swam in the pond.",
    "She has a pink dress.", "The ship sailed on the sea.", "Fish swim in the deep sea.",
    "The chick sat on a branch.", "I can see three green trees.", "The sheep sleep in the barn.",
    "We went to the shop for milk.", "The frog jumped into the pond.",
    "The cat played with a ball.", "Mom baked a cake for me.", "The kite flew high in the sky.",
    "He rode his bike up the hill.", "The boat floats on the lake.", "A goat ate the green grass.",
    "Rain fell on the tin roof.", "The train goes past the farm.", "The queen wore a gold crown.",
    "The bird built a nest in the tree.", "The fox hid in a dark den.",
    "The girl fed her pet bird.", "The boy kicked the ball to his dad.",
    "We packed a lunch for the trip.", "The crab crept on the sand.",
    "The bell rang at the end of the day.", "My mom gave me a hug.", "Was the dog on the bed?",
    "The sun is hot today.", "Put the cup on the desk.", "The black cat slept on the step.",
    "A brown cow stood in the field.", "The clown had a red nose.", "I hid the coin under the rug.",
    "The thin man held a long stick.", "The children splashed in the pool.",
    "Stop at the red light.", "The drum went bang bang bang.", "Dad and I dug a deep hole.",
    "The moon shone bright at night.", "A mouse ran out of the house.",
    "The toy boat sank in the tub.", "Pat the dog on his back.", "The wind blew the hat off.",
    "We sat by the camp fire.", "The farmer drove a red truck.", "I like to read books in bed.",
    "Ben dropped his pen on the floor.", "The snail is very slow.", "The swan glided on the lake.",
    "The chef cut the fresh bread.", "Ten hens pecked at the corn.", "The man fixed the gate.",
    "Do not drop the eggs.", "The dog dug up a bone.", "The bus stops at the corner.",
    "She wished for a pet pony.", "Jump over the big puddle.", "The tent was wet from the rain.",
    "The bat hung upside down.", "A spider spun a web.", "The thick fog hid the road.",
    "The plane flew over the town.", "The pup and the kid played in the yard.",
    "The wolf howled at the moon.", "The kid hopped on one foot.", "The baby duck swam to its mom.",
    "Dan grabbed the bag and ran.", "The dish fell and broke.", "A bird sang in the bright sun.",
]

_WORD = re.compile(r"[a-z]+(?:'[a-z]+)?")


def tokenize(text):
    """Lower case word tokens, punctuation removed."""
    return _WORD.findall((text or "").lower())


def _build_lexicon():
    words = set(_EXTRA.split())
    for group in (ANIMALS, PEOPLE, OBJECTS, ADJECTIVES, VERBS_MOVE, VERBS_TAKE, PLACES, FUNCTION_WORDS):
        words.update(group)
    for s in SENTENCE_BANK:
        words.update(tokenize(s))
    # names from the sentence bank and a few letter strings that are not real words
    return words - {"jum", "mut", "ben", "bob", "dan", "bot", "sop", "sod", "nit", "par", "bunt"}


LEXICON = _build_lexicon()
