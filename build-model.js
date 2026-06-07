/*
 * build-model.js
 * -----------------------------------------------------------------------------
 * One-off helper that turns the conversational English corpus below into
 * `model.json`, the "language model" that the app loads at runtime.
 *
 * This is the ONLY part of the project that uses Node. The web app itself is
 * plain ES5/vanilla JavaScript and never needs this file. Re-run it only if you
 * want to change the corpus:
 *
 *     node build-model.js
 *
 * The resulting model is a tiny n-gram (Markov) model: for every word, and for
 * every pair of words, we record which words tended to follow and how often.
 * That count table is, in spirit, exactly what a real LLM learns (just billions
 * of times bigger and with neural weights instead of plain counts).
 */

'use strict';

var fs = require('fs');

/*
 * A small corpus of ordinary, conversational English. Kept deliberately modest
 * (~a few hundred unique words) because the goal is to *demonstrate* how a
 * language model works, not to sound clever. Feel free to add more sentences;
 * richer text simply means richer responses.
 */
var CORPUS = [
  "hello there how are you doing today",
  "hi i am doing well thank you for asking",
  "i am a human and i would like to talk with you",
  "i am a small language model and i try my best to help",
  "how can i help you today",
  "i can help you learn how a language model works",
  "a language model reads your words and predicts the next word",
  "the next word is chosen from many possible words",
  "each word has a probability based on the words that came before",
  "this is how machines learn to write like people",
  "the weather today is nice and the sky is clear and blue",
  "i think the weather will be warm and sunny this afternoon",
  "do you like to read books and learn new things every day",
  "yes i love to read books about science and history and art",
  "reading is a wonderful way to learn about the world around us",
  "the world is full of interesting people and places and ideas",
  "tell me more about what you would like to know",
  "i would like to know how you guess the next word so well",
  "i guess the next word by looking at the words you wrote",
  "each guess is just a probability and not a perfect answer",
  "sometimes the answer is good and sometimes it is a little strange",
  "that is part of the fun of working with a language model",
  "let us talk about something fun and interesting together",
  "what is your favourite thing to do on a quiet day",
  "i enjoy helping people and answering questions all day long",
  "questions help me show you how my simple logic works",
  "my logic is built from counting words and their neighbours",
  "every word in the model has a list of words that follow it",
  "when you type a word i look up that list and pick a likely next word",
  "i pick the next word and then i pick another and another",
  "soon a whole sentence appears one word at a time",
  "this is the same idea behind very large models in the real world",
  "real models are trained on huge amounts of text from the internet",
  "they learn grammar and facts and style from all of that text",
  "but at heart they are still predicting the next word",
  "thank you for talking with me and learning how i think",
  "you are welcome i am happy to explain how i work",
  "the cat sat on the mat in the warm afternoon sun",
  "the dog ran across the green field chasing a small red ball",
  "children love to play games and laugh together in the park",
  "the river flows gently down to the wide and quiet sea",
  "mountains rise high above the clouds and touch the cold sky",
  "a good story can take you to places you have never been",
  "music brings people together and makes the heart feel light",
  "food is best when it is shared with friends and family",
  "time moves slowly when you wait and quickly when you play",
  "learning never stops because there is always more to discover",
  "please tell me what you are thinking about right now",
  "i am thinking about how words connect to form clear ideas",
  "ideas grow when we share them with other curious minds",
  "the future will bring many new tools and clever machines",
  "machines can help us but people give them their purpose",
  "i hope this little demo helps you understand the basic idea",
  "the basic idea is simple but the results can feel like magic",
  "magic is just a word for something we do not yet understand",
  "understanding comes one small step and one question at a time",
  "what would you like to ask me about next my friend",
  "i am here to chat and explain things as clearly as i can",
  "good morning i hope you slept well and feel rested today",
  "good night and may you have peaceful and pleasant dreams",
  "the morning sun rises slowly over the calm and quiet town",
  "people walk to work and the busy day slowly begins again",
  "coffee in the morning helps many people start the day right",
  "a kind word can change the whole mood of a difficult day",
  "be kind to others and they will often be kind to you",
  "we learn the most from the mistakes that we make along the way",
  "every mistake is a small lesson waiting to be understood",
  "do not worry if the answer is wrong because we can try again",
  "trying again is how both people and machines slowly improve",
  "the more you practise the better and faster you become at it",
  "practice and patience are the keys to learning almost anything",
  "i really enjoy these simple conversations about words and ideas",
  "words are the bricks and grammar is the glue that holds them",
  "a sentence is a small building made out of careful little words",
  "and now you know a little more about how all of this works",

  /* -- greetings & small talk -- */
  "hey there it is really nice to meet you today",
  "it is really nice to meet you and to chat for a while",
  "how has your day been going so far my friend",
  "my day has been going very well thank you for asking me",
  "i am glad to hear that your day is going well",
  "what have you been up to lately when you are not here",
  "i have been thinking about words and how they fit together",
  "it is always a good time to learn something new and useful",
  "i hope you are having a calm and pleasant kind of day",
  "let me know if there is anything i can help you with",
  "is there anything else you would like to talk about today",
  "i am always happy to keep the conversation going with you",

  /* -- feelings & encouragement -- */
  "how are you feeling about everything that is happening right now",
  "i am feeling curious and ready to learn as much as i can",
  "it is perfectly fine to feel unsure about new and tricky things",
  "take your time and remember that every small step really counts",
  "you are doing a great job and you should feel proud of that",
  "do not be too hard on yourself when things get difficult",
  "a calm mind makes it much easier to solve a hard problem",
  "rest when you are tired and you will think far more clearly",
  "every difficult day is followed by a brighter one in the end",
  "believe in yourself because you are more capable than you think",

  /* -- weather & nature -- */
  "the sky is a soft shade of orange as the sun goes down",
  "a gentle breeze moves through the tall trees in the quiet forest",
  "rain falls softly on the roof and the whole world feels calm",
  "the first snow of winter covers the streets in a soft white blanket",
  "in spring the flowers open and the birds begin to sing again",
  "summer days are long and warm and perfect for being outside",
  "autumn paints the leaves in shades of red and gold and brown",
  "the ocean waves roll in slowly and crash upon the sandy shore",
  "stars fill the night sky once the bright city lights go quiet",
  "the moon rises over the hills and lights the path back home",

  /* -- food -- */
  "a warm bowl of soup is wonderful on a cold winter evening",
  "fresh bread straight from the oven smells absolutely amazing",
  "we cooked a simple dinner and shared it around the table together",
  "a cup of tea in the afternoon is a small and lovely thing",
  "fruit and vegetables give your body the energy it needs each day",
  "cooking for the people you love is a kind and thoughtful act",

  /* -- work, learning & growth -- */
  "what kind of work do you enjoy doing the most these days",
  "i enjoy work that lets me learn and solve interesting problems",
  "a clear plan makes even a large task feel calm and manageable",
  "break a big problem into small pieces and solve them one by one",
  "ask good questions because a good question is half of the answer",
  "the best way to learn a new skill is to practise it every day",
  "mistakes are simply proof that you are trying something new",
  "reading widely fills your mind with fresh and useful ideas",
  "writing your thoughts down helps you see them far more clearly",
  "teaching someone else is one of the best ways to learn yourself",
  "stay curious and the world will always have more to teach you",

  /* -- technology & how models work -- */
  "computers follow simple rules very quickly and very carefully",
  "a program is just a clear set of steps for a machine to follow",
  "data is the raw material that every modern model learns from",
  "the model finds patterns in the data and uses them to predict",
  "a prediction is really just a very well educated kind of guess",
  "larger models see more text and so they learn richer patterns",
  "but every model whether small or large can still make mistakes",
  "it is wise to check the answer rather than trust it blindly",
  "the more context you give the model the better it can respond",
  "context means the words that came before the one being guessed",
  "this little model only looks back a few words at a time",
  "a real language model can look back across a whole long document",

  /* -- conversation glue & questions -- */
  "that is a really good question and i am happy to explain it",
  "let me think about that for a moment before i give an answer",
  "in other words the idea is simpler than it first appears to be",
  "to put it another way each word depends on the words before it",
  "does that make sense or would you like me to explain it again",
  "i would be glad to go over any part of it one more time",
  "feel free to ask me anything at all about how this works",
  "what would you like to explore together next in our little chat",
  "thank you so much for taking the time to talk with me today",
  "it has been a real pleasure to share these ideas with you",

  /* -- life, meaning & purpose -- */
  "life is a long and winding road full of surprises and lessons",
  "the meaning of life is something each person must discover for themselves",
  "many people search for purpose and meaning throughout their whole lives",
  "a life with purpose feels rich and full and deeply worthwhile",
  "finding meaning often comes from helping others and from honest work",
  "the purpose of a single day can be as simple as a kind act",
  "we give our lives meaning through love and work and friendship",
  "a meaningful life is built from small moments more than grand events",
  "purpose gives us a reason to wake up early and try again",
  "the deeper meaning of a moment is often hidden until much later",
  "life moves forward whether we are ready for the change or not",
  "every life holds both joy and sorrow in equal and fair measure",
  "the value of life grows when we share it with the people we love",
  "a quiet life can be just as rich as a busy and famous one",
  "we spend our lives learning who we truly are deep inside",

  /* -- emotions & the inner world -- */
  "joy and sorrow are two sides of the very same human coin",
  "fear is natural but courage means acting in spite of that fear",
  "hope is the quiet feeling that tomorrow can be better than today",
  "love is patient and gentle and it asks for very little in return",
  "anger fades faster when we pause and take a slow deep breath",
  "sadness is a heavy cloud that always passes given enough time",
  "gratitude turns what we already have into more than enough",
  "loneliness is eased the moment we reach out to another person",
  "happiness is not a place to arrive but a way to travel",
  "peace of mind is worth more than gold or fame or power",
  "trust is built slowly over time and broken in a single moment",
  "compassion means feeling the pain of another as if it were your own",
  "pride can lift us up or it can blind us to our faults",
  "wonder is the feeling that keeps a curious mind forever young",
  "shame loses its grip the moment we speak it out loud",

  /* -- relationships, family & friends -- */
  "family is the small circle of people who know us best of all",
  "a true friend stays close in good times and in hard times alike",
  "parents work hard so their children can have a better future",
  "brothers and sisters argue and laugh and grow up side by side",
  "a grandmother tells old stories that carry the wisdom of years",
  "marriage is a daily choice to care for another person",
  "children learn far more from what we do than from what we say",
  "neighbours who help each other turn a street into a community",
  "a good conversation with a friend can heal a tired heart",
  "forgiveness frees both the person who gives it and the one who receives",
  "we keep our friends by listening as much as we speak",
  "strangers become friends through small acts of everyday kindness",
  "love within a family is the strongest force that most of us know",
  "saying sorry is hard but it mends what silence would slowly break",

  /* -- home & daily life -- */
  "home is the place where we feel safe and warm and welcome",
  "in the kitchen we keep plates and cups and bowls and spoons",
  "the living room has a soft couch a lamp and a wooden table",
  "every morning i make the bed and open the curtains wide",
  "the kettle boils while i butter a slice of warm fresh toast",
  "we sweep the floor wash the dishes and fold the clean laundry",
  "a tidy room makes for a calm and a settled mind",
  "the old clock on the wall ticks softly through the quiet house",
  "i water the plants on the windowsill before i leave for work",
  "keys wallet and phone are the three things i must never forget",
  "the garden behind the house is full of herbs and bright flowers",
  "at night we lock the door and turn off all the lights",
  "a candle and a good book make a cold evening feel cosy",
  "the cupboard is stocked with rice and beans and oil and salt",

  /* -- city, travel & the wider world -- */
  "the city is alive with cars and buses and hurrying crowds",
  "trains carry thousands of people to work across the busy country",
  "we packed our bags and set off on a long awaited journey",
  "travel opens the mind to new languages and customs and food",
  "the airport buzzed with travellers heading to far away places",
  "a map and a sense of adventure are all you really need",
  "we crossed the border and everything around us felt brand new",
  "the village by the coast was quiet peaceful and very small",
  "tourists wandered the old town taking photographs of the bridges",
  "a long road trip reveals the true size and beauty of a country",
  "the harbour was full of boats rocking gently on the tide",
  "every culture has its own music its own dance and its own food",
  "the desert stretched for miles under a vast and burning sun",
  "we climbed the hill to watch the city lights flicker at dusk",

  /* -- work, money & purpose -- */
  "work gives shape to our days and a place in the wider world",
  "a fair wage lets a family pay the rent and buy the groceries",
  "saving a little money each month builds real security over years",
  "a good leader listens carefully before making any big decision",
  "teamwork turns a hard task into something we can finish together",
  "honesty at work earns a kind of trust that money cannot buy",
  "many people dream of a job that feels useful and also pays well",
  "a small business is built on long hours and stubborn hope",
  "money is a useful tool but a poor master of our lives",
  "retirement is the reward for a lifetime of patient steady effort",
  "a career is a long path made of many small careful steps",
  "the market opens early and the traders shout out their prices",

  /* -- learning, books & ideas -- */
  "a library is a quiet treasure house of human knowledge and dreams",
  "a single good book can change the whole direction of a life",
  "education is the surest way out of poverty and into freedom",
  "history teaches us how people lived loved and struggled before us",
  "philosophy asks the hard questions about truth and right and wrong",
  "language lets us carry ideas across distance and across time",
  "a curious child asks a hundred questions before breakfast",
  "knowledge grows when it is shared rather than locked away",
  "we stand on the shoulders of the thinkers who came before us",
  "writing a clear sentence is harder and rarer than people think",
  "poetry packs deep feeling into a very small number of words",
  "an open mind is the single best tool for a lifelong learner",

  /* -- science, space & nature's laws -- */
  "science is a careful method for asking nature honest questions",
  "the sun is a giant star that gives our planet light and heat",
  "the earth turns once each day which gives us morning and night",
  "gravity pulls every object gently toward the centre of the earth",
  "water freezes into ice and boils away into invisible steam",
  "the human body is made of billions of tiny living cells",
  "the brain stores memories and controls the beating of the heart",
  "light from distant stars takes many years to reach our eyes",
  "the moon pulls the oceans and creates the rising and falling tides",
  "plants turn sunlight and water into the air that we all breathe",
  "an experiment can prove an old idea wrong in a single afternoon",
  "the universe is far larger and older than the mind can grasp",

  /* -- nature, seasons & animals -- */
  "a tall oak tree can live for hundreds of quiet patient years",
  "bees move from flower to flower carrying pollen as they go",
  "a wild river carves a deep canyon over millions of long years",
  "birds fly south for the winter and return again every spring",
  "a fox slips silently through the long grass at the edge of dusk",
  "the forest is home to deer rabbits owls and countless insects",
  "snow falls quietly and covers the fields in a clean white sheet",
  "the first warm day of spring fills the air with the smell of rain",
  "a horse gallops freely across the open and golden meadow",
  "fish dart between the rocks in the cold and crystal stream",
  "thunder rumbles in the distance as the storm rolls slowly closer",
  "a butterfly rests for a moment on a bright and open petal",

  /* -- food, health & the body -- */
  "a balanced meal of grains and vegetables keeps the body strong",
  "drinking enough water each day keeps the mind sharp and clear",
  "a long walk in fresh air is good for the body and the soul",
  "sleep is the quiet medicine that repairs us every single night",
  "laughter really is one of the finest and cheapest forms of healing",
  "a doctor listens to the heart and asks about how you feel",
  "exercise builds not only strong muscles but also a calmer mind",
  "an apple a handful of nuts and some water make a fine snack",
  "stress melts away when we breathe slowly and let our shoulders drop",
  "a home cooked meal shared with family nourishes more than the body",

  /* -- art, music & beauty -- */
  "music can carry a memory more powerfully than any photograph",
  "a painter mixes colours to capture the light of a single hour",
  "dance lets the body speak the words the mouth cannot find",
  "a beautiful song can bring a whole crowded room to silence",
  "art reminds us that beauty is worth making even when it is hard",
  "a single melody can travel across centuries and still move us",
  "the theatre lets us live a hundred lives in a single evening",
  "a film tells a story through pictures sound and careful silence",

  /* -- time, memory & the future -- */
  "time is the one resource that we can never earn back once spent",
  "memory is a strange and selective keeper of our personal history",
  "the past shapes us but it does not have to define our future",
  "tomorrow is a fresh page on which nothing has yet been written",
  "we remember the people who were kind to us when we were young",
  "a single photograph can hold a whole afternoon from long ago",
  "the future arrives one quiet ordinary day at a time",
  "patience is simply trusting that good things take their own time",
  "old age brings the gift of perspective earned over many decades",

  /* -- hopes, dreams & encouragement -- */
  "a dream becomes a plan the moment you write down the first step",
  "do not let the fear of failing stop you from ever beginning",
  "great things are built by ordinary people who simply refuse to quit",
  "you are allowed to start over as many times as you need to",
  "small daily habits shape a life far more than rare grand gestures",
  "the only certain failure is the attempt you never even try",
  "keep going because the hardest part is often just before the dawn",
  "your future self will thank you for the work you begin today",

  /* -- people & professions -- */
  "the teacher patiently explained the lesson to her eager young students",
  "a farmer rises before dawn to feed the animals and plough the fields",
  "the baker kneads the dough and fills the shop with a warm smell",
  "a nurse cares for the sick with steady hands and a gentle voice",
  "the pilot guided the heavy aircraft safely through the stormy clouds",
  "an engineer designs bridges that must stand for a hundred years",
  "the carpenter measured the plank twice before making a single cut",
  "a gardener trims the hedges and plants fresh seeds every season",
  "the sailor read the stars to steer the ship across the dark water",
  "a soldier learns discipline courage and loyalty to the people beside him",
  "the chef tasted the sauce and added a pinch more pepper and salt",
  "a tailor stitched the torn jacket back together with neat tiny seams",
  "the firefighter rushed into the smoke to rescue the frightened family",
  "a scientist spends years patiently chasing a single difficult answer",
  "the lawyer argued the case with clear logic and a calm steady tone",
  "an artist sees beauty in the ordinary things that others walk past",
  "the mechanic listened to the engine and knew at once what was wrong",
  "a librarian helped the boy find a book about dinosaurs and volcanoes",

  /* -- tools, clothing & everyday objects -- */
  "he reached for the hammer the nails and a sturdy wooden ladder",
  "she wrapped a warm scarf around her neck and pulled on her gloves",
  "a heavy winter coat and leather boots kept the cold wind away",
  "the toolbox held a wrench a screwdriver pliers and a roll of tape",
  "he wore a clean white shirt dark trousers and polished black shoes",
  "the umbrella turned inside out in the sudden gust of strong wind",
  "she packed a notebook a pencil and a bottle of water in her bag",
  "the old camera captured the wedding in soft and golden colour",
  "a needle and thread can mend almost any small tear or loose button",
  "he sharpened the knife and chopped the onions garlic and carrots",

  /* -- food in detail -- */
  "the soup was rich with potato carrot onion and a hint of thyme",
  "she spread honey and butter across a thick slice of fresh bread",
  "the cheese was sharp the grapes were sweet and the wine was dry",
  "we squeezed a lemon over the fish and served it with warm rice",
  "the market sold tomatoes peppers cucumbers apples and ripe bananas",
  "a bowl of berries with yoghurt makes a bright and healthy breakfast",
  "the cake was layered with cream strawberries and a dusting of sugar",
  "garlic ginger and chilli give the stew a deep and warming flavour",
  "a strong cup of coffee and a flaky pastry started the morning right",

  /* -- animals of the world -- */
  "an elephant uses its long trunk to drink water and gather food",
  "the lion rested in the shade while the herd grazed on the plain",
  "a whale sang its deep slow song far beneath the cold blue ocean",
  "dolphins leapt and played in the foaming wake behind the boat",
  "the eagle soared high above the valley searching for its next meal",
  "a wolf howled at the pale moon from the dark edge of the forest",
  "sheep and goats grazed quietly on the steep and rocky hillside",
  "the farmer kept cows chickens ducks and a noisy old rooster",
  "a tiny spider spun a perfect web between the gate and the wall",
  "the cat stretched yawned and curled up in the warm patch of sun",
  "a curious squirrel buried an acorn beneath the old apple tree",

  /* -- places & buildings -- */
  "the museum displayed ancient pottery paintings statues and gold coins",
  "the hospital was busy with doctors nurses patients and worried families",
  "an old stone castle stood proudly on the cliff above the grey sea",
  "the cathedral rose high with tall windows of red and blue glass",
  "the factory hummed with machines turning metal into finished parts",
  "a lighthouse warned the ships away from the sharp and hidden rocks",
  "the school bell rang and children poured into the sunny playground",
  "the train station echoed with announcements footsteps and slamming doors",
  "a tall tower of glass and steel reflected the orange evening sky",
  "the quiet chapel offered shelter rest and a moment of calm prayer",

  /* -- landscapes & weather -- */
  "the valley below was green and dotted with tiny white farmhouses",
  "a deep cave wound far into the cold and silent heart of the mountain",
  "the island lay alone in a wide and shimmering turquoise sea",
  "mist rolled across the still lake in the grey light of early morning",
  "a thundering waterfall crashed into the pool of foam far below",
  "the glacier moved a few slow inches down the valley every year",
  "an ancient volcano slept beneath a thick blanket of green forest",
  "lightning split the sky and rain hammered hard against the windows",
  "a rainbow arched across the valley after the brief afternoon shower",
  "the wind howled across the moor and bent the heather to the ground",

  /* -- abstract ideas & values -- */
  "freedom means little without the responsibility to use it wisely",
  "justice should be the same for the rich and for the poor alike",
  "honour is doing the right thing even when nobody is watching you",
  "dignity is treating every single person as someone who truly matters",
  "mercy chooses gentleness when strength could easily choose to punish",
  "faith is holding on to hope when the evidence is hard to see",
  "doubt is not the enemy of truth but often the road toward it",
  "reason and imagination together solve problems neither could alone",
  "creativity is the courage to try an idea that might not work",
  "ambition is healthy as long as kindness travels right beside it",
  "wisdom is knowing the difference between what we can and cannot change",
  "humility lets us learn from anyone we happen to meet",
  "integrity means your words and your actions tell the very same story",
  "tolerance is making room for people who think differently than we do",

  /* -- activities, sport & play -- */
  "the children kicked the ball laughing across the muddy green field",
  "she swam steady laps in the cool blue pool every single morning",
  "the runners gathered at dawn for the long race through the hills",
  "he learned slowly to ride the bicycle without falling onto the grass",
  "a quiet game of chess can last for hours of careful patient thought",
  "the climbers roped together and inched up the sheer rock face",
  "fishing teaches a kind of patience that the busy world has forgotten",
  "the whole village gathered to dance and sing at the summer festival",
  "we flew a bright red kite high above the windy open beach",

  /* -- light conversation extras -- */
  "honestly that is one of the most interesting questions i have heard",
  "to be fair there is usually more than one good way to see a thing",
  "in my experience the simplest explanation is often the correct one",
  "if you think about it everything is connected to everything else",
  "of course i could be wrong and i am always glad to learn more",
  "let me put that a different way so the idea is easier to follow",
  "now that you mention it i had never quite seen it like that before",

  /* -- music & instruments -- */
  "she played a gentle tune on the piano while the rain fell outside",
  "the guitar the violin and the flute blended into one warm sound",
  "a steady drum beat set the rhythm for the dancers in the square",
  "he practised the trumpet every evening until the notes came clean",
  "the orchestra tuned their strings before the conductor raised his baton",
  "a single cello can sound as deep and sad as the human voice",

  /* -- colours & light -- */
  "the sunset burned in shades of crimson orange purple and gold",
  "her emerald scarf stood out against the silver grey of the morning",
  "the artist chose scarlet for the petals and yellow for the bright centre",
  "a coat of fresh blue paint made the old wooden door look new",
  "the lake mirrored the pink sky in a perfect upside down painting",

  /* -- the body & movement -- */
  "she rolled her shoulders stretched her arms and bent her stiff knees",
  "he hurt his ankle and had to rest his foot for a whole week",
  "a firm handshake needs a steady wrist and a confident grip",
  "the dancer balanced on her toes and reached her fingers to the sky",
  "deep breaths fill the lungs and slow the racing of a nervous heart",

  /* -- transport & getting around -- */
  "the ferry chugged slowly across the wide and choppy river mouth",
  "a yellow tram rattled past the cafe where we drank our coffee",
  "he rode his motorcycle down the empty coast road at sunrise",
  "the subway was crowded with commuters reading phones and newspapers",
  "a helicopter circled the valley searching for the lost young hikers",
  "we cycled along the canal past the willows and the painted boats",

  /* -- school & subjects -- */
  "in mathematics we learn that patient logic beats a wild lucky guess",
  "chemistry mixes simple elements into surprising and useful new things",
  "biology studies how living creatures grow adapt and slowly change",
  "geography maps the rivers mountains deserts and oceans of the earth",
  "in class the students raised their hands to answer the hard question",
  "homework felt heavy but it slowly built a strong and steady habit",

  /* -- weather in detail -- */
  "a thin frost covered the grass and sparkled in the early sunlight",
  "hail clattered on the tin roof during the short violent storm",
  "a soft drizzle hung in the air all through the grey afternoon",
  "thick fog swallowed the harbour and muffled the sound of the bells",
  "a warm breeze carried the scent of cut grass across the open park",
  "the heat of midday drove everyone into the cool shade of the trees",

  /* -- numbers, plans & ordinary errands -- */
  "first we wrote a list then we counted the coins in the old jar",
  "the meeting starts at nine so please arrive a few minutes early",
  "she divided the cake into eight equal slices for the hungry guests",
  "we posted the letter paid the bills and returned the library books",
  "a dozen eggs a loaf of bread and some milk were all we needed",
  "the calendar was full of birthdays appointments and quiet free days",

  /* -- density pass: existing words recombined into new conversational paths --
     These sentences add very few new words on purpose. Their job is to give the
     common words many more possible continuations, so the model drifts less and
     stitches fewer unrelated fragments. */
  "i think that is a good idea and i would like to try it",
  "i think that we can learn a lot from a simple question",
  "i think it is time to take a slow deep breath and begin",
  "i think the best way to learn is to ask and to listen",
  "i would like to know more about how you see the world",
  "i would like to learn how to do this the right way",
  "i would like to share a few of my own ideas with you",
  "do you think that people change as they grow older and wiser",
  "do you think it is better to plan or to simply begin",
  "do you like to learn new things or to rest and reflect",
  "do you want to talk about work or about life and family",
  "it is a good day to learn something new and useful",
  "it is good to share what we know with other people",
  "it is hard to know the answer before we ask the question",
  "it is always a good time to be kind to the people we meet",
  "it is not easy but it is worth the time and the effort",
  "the more we learn the more we want to know and to understand",
  "the more you give the more you seem to get in the end",
  "the more we share our ideas the better they tend to become",
  "the best part of the day is a quiet talk with a good friend",
  "the best way to begin is to take one small careful step",
  "the best ideas often come when we rest and let the mind wander",
  "a good question is the first step toward a good clear answer",
  "a good friend listens far more than a good friend speaks",
  "a good plan is simple enough to remember and to follow",
  "a kind word at the right time can change a whole day",
  "a small change made every day adds up to a large one",
  "we learn the most when we are not afraid to be wrong",
  "we learn to write by reading and we learn to think by asking",
  "we can do hard things when we take them one step at a time",
  "we should be patient with others and patient with ourselves",
  "people often want the same simple things in their daily lives",
  "people learn in different ways and at their own steady pace",
  "people remember how you made them feel more than what you said",
  "life is better when we slow down and notice the small things",
  "life gives us time and it is up to us how we spend it",
  "life is full of questions that have more than one good answer",
  "time spent with the people we love is never time that is wasted",
  "time and patience can solve many problems that seem too hard",
  "to learn well you must be willing to begin again and again",
  "to understand an idea try to explain it to another person",
  "to live well is to keep learning for your whole life",
  "when we listen with care we learn things words alone cannot teach",
  "when you are not sure it is fine to say that you do not know",
  "when the day is hard a good night of sleep makes it lighter",
  "what we do each day slowly becomes the shape of our whole life",
  "what matters most is rarely the thing that feels urgent today",
  "how we begin a day often decides how the rest of it will go",
  "how you treat people says far more about you than your words do",
  "if you want to learn fast then teach what you already know",
  "if we are honest about what we do not know we can learn it",
  "every day is a new chance to begin again and to do better",
  "every person we meet has something useful they could teach us",
  "every good habit begins as one small choice we make today",
  "this is a simple idea but it is one worth coming back to",
  "this is the kind of question that has no single perfect answer",
  "that is a good point and it gives me something to think about",
  "that is true and it is also a little more complex than it looks",
  "and the more we talk the more i understand what you mean",
  "and so the small steps slowly add up to a real change",
  "so the idea is simple even if it is hard to do in practice",
  "yes i agree and i think there is even more we could say",
  "well it depends on what you care about the most right now",
  "of course there is always more than one way to look at it"
];

/* -------------------------------------------------------------------------- */
/* Tokeniser — must match the one in app.js so the model lines up at runtime. */
/* -------------------------------------------------------------------------- */
function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z'\s]/g, ' ')   // keep letters and apostrophes only
    .split(/\s+/)
    .filter(function (t) { return t.length > 0; });
}

/* -------------------------------------------------------------------------- */
/* Extra vocabulary: public-domain books in ./sources/*.txt                   */
/* -------------------------------------------------------------------------- */
/*
 * The hand-written CORPUS above gives the model its conversational "voice", but
 * only ~1,600 unique words. To reach a much larger vocabulary we also read any
 * plain-text books dropped into the ./sources folder (Project Gutenberg files
 * work well — they are public domain). The books are split into sentences and
 * added to the training data, which is how the vocabulary climbs into the
 * thousands while still carrying real word-order patterns.
 *
 * The conversational CORPUS is trained with a higher WEIGHT so that, for normal
 * chat, its phrasings still win — the books mostly contribute breadth and the
 * fallback paths for rarer words.
 */
var CONVO_WEIGHT = 6;     // how strongly the curated corpus outweighs the books
var MIN_SENT = 4;         // ignore sentence fragments shorter than this
var MAX_SENT = 40;        // ignore runaway "sentences" longer than this

// Strip Project Gutenberg's licence header/footer, then split into sentences.
function loadBookSentences(text) {
  var start = text.search(/\*\*\*\s*START OF (THE|THIS) PROJECT GUTENBERG/i);
  var end   = text.search(/\*\*\*\s*END OF (THE|THIS) PROJECT GUTENBERG/i);
  if (start !== -1) text = text.slice(text.indexOf('\n', start) + 1);
  if (end !== -1)   text = text.slice(0, text.lastIndexOf('***', end >= 0 ? text.length : end));

  return text
    .replace(/\s+/g, ' ')          // collapse all whitespace/newlines
    .split(/(?<=[.!?])\s+/)        // break on sentence-ending punctuation
    .map(function (s) { return s.trim(); })
    .filter(function (s) { return s.length > 0; });
}

var bookSentences = [];
var bookFiles = [];
if (fs.existsSync('sources')) {
  fs.readdirSync('sources')
    .filter(function (f) { return /\.txt$/i.test(f); })
    .forEach(function (f) {
      bookFiles.push(f);
      var raw = fs.readFileSync('sources/' + f, 'utf8');
      bookSentences = bookSentences.concat(loadBookSentences(raw));
    });
}

/* -------------------------------------------------------------------------- */
/* Build the count tables.                                                    */
/* -------------------------------------------------------------------------- */
var unigrams = {};        // word -> total count (how common a word is)
var bigrams = {};         // word -> { nextWord -> count }
var trigrams = {};        // "wordA wordB" -> { nextWord -> count }
var quadgrams = {};       // "wordA wordB wordC" -> { nextWord -> count }
var starts = {};          // word -> count (words that begin a sentence)

function bump(table, key, word, n) {
  if (!table[key]) table[key] = {};
  table[key][word] = (table[key][word] || 0) + n;
}

// Train the tables on one sentence, counting everything `weight` times.
function train(sentence, weight) {
  var words = tokenize(sentence);
  if (words.length < MIN_SENT || words.length > MAX_SENT) return 0;

  starts[words[0]] = (starts[words[0]] || 0) + weight;

  for (var i = 0; i < words.length; i++) {
    unigrams[words[i]] = (unigrams[words[i]] || 0) + weight;
    if (i + 1 < words.length) bump(bigrams, words[i], words[i + 1], weight);
    if (i + 2 < words.length) bump(trigrams, words[i] + ' ' + words[i + 1], words[i + 2], weight);
    if (i + 3 < words.length) bump(quadgrams, words[i] + ' ' + words[i + 1] + ' ' + words[i + 2], words[i + 3], weight);
  }
  return 1;
}

var convoTrained = 0, bookTrained = 0;
CORPUS.forEach(function (s) { convoTrained += train(s, CONVO_WEIGHT); });
bookSentences.forEach(function (s) { bookTrained += train(s, 1); });

/* -------------------------------------------------------------------------- */
/* Prune singleton quadgrams.                                                 */
/* -------------------------------------------------------------------------- */
/*
 * Quadgrams from the books are almost all count-1 (verbatim phrases that occur
 * once). They bloat the file and just make the model "parrot" the book, so we
 * drop them. The curated corpus quadgrams survive because they were counted
 * CONVO_WEIGHT times. Rarer words simply back off to trigrams/bigrams — which
 * is exactly what back-off is for.
 */
var prunedQuads = 0;
Object.keys(quadgrams).forEach(function (key) {
  var row = quadgrams[key], kept = {}, any = false;
  Object.keys(row).forEach(function (w) {
    if (row[w] >= 2) { kept[w] = row[w]; any = true; }
    else prunedQuads++;
  });
  if (any) quadgrams[key] = kept;
  else delete quadgrams[key];
});

var vocab = Object.keys(unigrams).sort();
var totalWords = vocab.reduce(function (sum, w) { return sum + unigrams[w]; }, 0);

var model = {
  meta: {
    name: 'slm — small language model',
    description: 'An n-gram (Markov) model built from a curated conversational corpus '
      + 'plus public-domain text for vocabulary breadth.',
    sentences: convoTrained + bookTrained,
    curatedSentences: convoTrained,
    bookSentences: bookTrained,
    sources: bookFiles,
    vocabularySize: vocab.length,
    totalWords: totalWords
  },
  vocab: vocab,
  unigrams: unigrams,
  starts: starts,
  bigrams: bigrams,
  trigrams: trigrams,
  quadgrams: quadgrams
};

fs.writeFileSync('model.json', JSON.stringify(model, null, 2));

var bytes = fs.statSync('model.json').size;
console.log('model.json written.');
console.log('  sources       :', bookFiles.length ? bookFiles.join(', ') : '(none)');
console.log('  curated sents :', convoTrained, '(weight x' + CONVO_WEIGHT + ')');
console.log('  book sents    :', bookTrained);
console.log('  vocabulary    :', model.meta.vocabularySize, 'unique words');
console.log('  total words   :', model.meta.totalWords);
console.log('  bigram keys   :', Object.keys(bigrams).length);
console.log('  trigram keys  :', Object.keys(trigrams).length);
console.log('  quadgram keys :', Object.keys(quadgrams).length, '(' + prunedQuads + ' singletons pruned)');
console.log('  file size     :', (bytes / 1048576).toFixed(2), 'MB');
