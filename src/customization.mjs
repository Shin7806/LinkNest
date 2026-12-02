export const ACCENTS = ["amber", "blue", "teal", "violet", "rose", "slate"];
const group = (label, entries) => ({ label, items: entries.map(([value, name, keywords = ""]) => ({ value, label: name, keywords })) });

export const FOLDER_ICON_GROUPS = [
  group("Library & favorites", [
    ["folder", "Folder"], ["archive", "Archive", "storage box"], ["heart", "Heart", "love favorite"], ["star", "Star", "favorite"],
    ["bookmark", "Bookmark", "saved"], ["flag", "Flag"], ["tag", "Tag", "label"], ["inbox", "Inbox"],
    ["clock", "Clock", "watch later time"], ["calendar", "Calendar", "date"], ["check", "Check", "complete done"], ["list", "List", "collection"],
  ]),
  group("Film & sound", [
    ["film", "Film", "movie cinema"], ["play", "Play", "video"], ["music", "Music", "audio song"], ["camera", "Camera", "photo photography"],
    ["headphones", "Headphones", "audio music"], ["video", "Video", "movie"], ["tv", "Television", "screen show"], ["radio", "Radio", "audio"],
    ["mic", "Microphone", "voice audio"], ["podcast", "Podcast"], ["disc", "Disc", "album music"], ["clapperboard", "Clapperboard", "movie cinema"],
  ]),
  group("Learning & ideas", [
    ["book", "Book", "reading education"], ["graduation", "Graduation", "school education"], ["brain", "Brain", "ideas learning"], ["lightbulb", "Light bulb", "ideas"],
    ["notebook", "Notebook", "notes"], ["library", "Library", "books"], ["newspaper", "Newspaper", "news"], ["pen", "Pen", "writing"],
    ["ruler", "Ruler", "design measure"], ["calculator", "Calculator", "math"], ["languages", "Languages", "translation"], ["microscope", "Microscope", "science research"],
  ]),
  group("Design & technology", [
    ["code", "Code", "programming"], ["terminal", "Terminal", "programming"], ["laptop", "Laptop", "computer"], ["palette", "Palette", "art colors"],
    ["brush", "Brush", "art painting"], ["scissors", "Scissors", "craft edit"], ["wand", "Magic wand", "effects"], ["sparkles", "Sparkles", "magic"],
    ["pentool", "Pen tool", "vector design"], ["layers", "Layers", "design"], ["layout", "Layout", "design interface"], ["compass", "Compass", "direction"],
  ]),
  group("Places & everyday", [
    ["globe", "Globe", "world travel"], ["map", "Map", "travel"], ["mountain", "Mountain", "outdoors"], ["trees", "Trees", "forest nature"],
    ["sun", "Sun", "day summer"], ["moon", "Moon", "night"], ["cloud", "Cloud", "weather"], ["plane", "Plane", "travel flight"],
    ["train", "Train", "travel"], ["bike", "Bicycle", "cycling"], ["coffee", "Coffee", "drink"], ["utensils", "Food", "cooking recipe"],
  ]),
  group("Work & play", [
    ["briefcase", "Briefcase", "work business"], ["building", "Building", "architecture"], ["users", "People", "team"], ["chart", "Chart", "data business"],
    ["target", "Target", "goals"], ["trophy", "Trophy", "award sport"], ["rocket", "Rocket", "launch space"], ["gift", "Gift", "present"],
    ["shoppingbag", "Shopping bag", "commerce"], ["shield", "Shield", "security"], ["gamepad", "Game controller", "gaming"], ["dumbbell", "Dumbbell", "fitness sport"],
  ]),
];

export const FOLDER_EMOJI_GROUPS = [
  group("Film, music & creativity", [
    ["🎬", "Clapperboard", "movie film cinema"], ["🎵", "Music note", "audio song"], ["🍿", "Popcorn", "movie cinema"], ["🎨", "Artist palette", "art color"],
    ["🎥", "Movie camera", "film cinema"], ["📷", "Camera", "photography"], ["🎧", "Headphones", "audio music"], ["🎤", "Microphone", "singing voice"],
    ["🎹", "Piano", "music"], ["🎸", "Guitar", "music"], ["🥁", "Drum", "music"], ["🎻", "Violin", "music"],
    ["📺", "Television", "screen show"], ["📻", "Radio", "audio"], ["🎭", "Theater masks", "drama"], ["🖌️", "Paintbrush", "art"],
  ]),
  group("Study & technology", [
    ["📚", "Books", "reading school"], ["🧠", "Brain", "learning ideas"], ["💻", "Laptop", "computer programming"], ["📖", "Open book", "reading"],
    ["🎓", "Graduation cap", "education school"], ["📝", "Notes", "writing"], ["✏️", "Pencil", "writing"], ["💡", "Light bulb", "ideas"],
    ["🔬", "Microscope", "science"], ["🔭", "Telescope", "space science"], ["🧪", "Test tube", "science"], ["🧮", "Abacus", "math"],
    ["⌨️", "Keyboard", "computer"], ["🖥️", "Desktop computer", "technology"], ["📱", "Mobile phone", "technology"], ["🤖", "Robot", "technology ai"],
  ]),
  group("Nature & travel", [
    ["🌍", "Globe", "world earth travel"], ["🏖️", "Beach", "vacation summer"], ["🌿", "Herb", "plant nature"], ["🌲", "Evergreen tree", "forest"],
    ["🌻", "Sunflower", "flower"], ["🌸", "Cherry blossom", "flower"], ["🍃", "Leaves", "nature"], ["🌊", "Ocean wave", "sea water"],
    ["⛰️", "Mountain", "outdoors"], ["☀️", "Sun", "summer day"], ["🌙", "Moon", "night"], ["🌈", "Rainbow", "colors weather"],
    ["✈️", "Airplane", "travel flight"], ["🚆", "Train", "travel"], ["🚲", "Bicycle", "cycling"], ["🗺️", "World map", "travel"],
  ]),
  group("Food & everyday", [
    ["☕", "Coffee", "drink"], ["🍵", "Tea", "drink"], ["🍕", "Pizza", "food"], ["🍜", "Noodles", "food recipe"],
    ["🍰", "Cake", "dessert baking"], ["🥐", "Croissant", "baking breakfast"], ["🍓", "Strawberry", "fruit"], ["🥑", "Avocado", "food"],
    ["🍳", "Cooking", "food recipe"], ["🥗", "Salad", "food health"], ["🍦", "Ice cream", "dessert"], ["🍋", "Lemon", "fruit"],
    ["🏠", "House", "home"], ["🛋️", "Sofa", "home interior"], ["🪴", "Potted plant", "home nature"], ["🕯️", "Candle", "home calm"],
  ]),
  group("Favorites & organization", [
    ["✨", "Sparkles", "magic favorite"], ["❤️", "Red heart", "love favorite"], ["⭐", "Star", "favorite"], ["🔥", "Fire", "hot"],
    ["💫", "Dizzy star", "sparkle"], ["💛", "Yellow heart", "love"], ["💙", "Blue heart", "love"], ["💜", "Purple heart", "love"],
    ["📁", "Folder", "collection files"], ["🗂️", "File dividers", "organization"], ["📌", "Pushpin", "saved"], ["🔖", "Bookmark", "saved"],
    ["📦", "Package", "archive storage"], ["🗓️", "Calendar", "date plans"], ["⏰", "Alarm clock", "watch later"], ["✅", "Check mark", "done complete"],
  ]),
  group("Work, sport & play", [
    ["🎮", "Video game", "gaming controller"], ["🕹️", "Joystick", "gaming"], ["🎲", "Dice", "game"], ["🧩", "Puzzle", "game"],
    ["⚽", "Soccer ball", "football sport"], ["🏀", "Basketball", "sport"], ["🏋️", "Weight lifting", "fitness sport"], ["🧘", "Meditation", "yoga calm"],
    ["🏆", "Trophy", "award sport"], ["🎯", "Target", "goal"], ["🚀", "Rocket", "launch space"], ["💼", "Briefcase", "business work"],
    ["📊", "Chart", "data business"], ["🛠️", "Tools", "work craft"], ["🎁", "Gift", "present"], ["🎉", "Party popper", "celebrate"],
  ]),
];
export const FOLDER_ICONS = FOLDER_ICON_GROUPS.flatMap((section) => section.items.map((item) => item.value));
export const FOLDER_EMOJIS = FOLDER_EMOJI_GROUPS.flatMap((section) => section.items.map((item) => item.value));

export function findFolderChoices(kind, query = "") {
  const terms = String(query).trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return (kind === "emoji" ? FOLDER_EMOJI_GROUPS : FOLDER_ICON_GROUPS)
    .map((section) => ({ ...section, items: section.items.filter((item) => {
      const text = `${section.label} ${item.label} ${item.value} ${item.keywords}`.toLocaleLowerCase();
      return terms.every((term) => text.includes(term));
    }) }))
    .filter((section) => section.items.length > 0);
}
