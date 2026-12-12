# Kontho BD 🇧🇩
### Bringing Bangladesh closer, one language at a time.

Kontho is an AI-powered application that helps people across Bangladesh understand each other's regional languages and dialects.

Bangladesh is home to a remarkable diversity of languages and dialects. Yet, people from different regions can sometimes struggle to understand one another.

I want to change that.

**Live application:** https://konthobd.lovable.app

---

## The Story

Kontho started with my cousin.

She once visited a parlour where the women working there were speaking Chakma. She couldn't understand what they were saying.

It was a small everyday experience, but it got us thinking about a much bigger problem. Millions of people in Bangladesh communicate in regional languages that others may not understand. Despite living in the same country, language can sometimes become a barrier between people.

My cousin came up with the idea of building something that could translate these conversations.

I decided to explore whether AI could make it possible.

### Starting with Gemini

I started by building a basic prototype using Google's free Gemini API.

The idea was straightforward: users would speak or type in a regional language, and AI would translate it into Standard Bangla.

The first prototype worked to some extent, but there were two major problems. Responses were painfully slow, and the model wasn't intelligent enough to consistently understand regional dialects.

Chakma was particularly challenging.

I knew the idea had potential, but the technology wasn't quite there yet.

### Finding Lovable AI

While exploring alternatives, I discovered Lovable AI. It provided access to major AI models through its platform under a single subscription, which made experimenting with more capable models considerably easier.

I moved the application over to Lovable AI.

The improvement was noticeable. Translation quality became significantly better, and the application started feeling much closer to what I had originally imagined.

But one problem remained.

I still couldn't reliably get Chakma working.

Switching to a more capable model had improved the application, but it hadn't solved the underlying problem. General-purpose AI models don't necessarily have enough knowledge of every regional language, especially languages with limited digital representation.

I needed a different approach.

### Discovering RAG

I started researching how developers make AI applications work with information that isn't necessarily available in a model's existing knowledge.

That's when I came across Retrieval-Augmented Generation, commonly known as RAG.

The concept was interesting: instead of expecting the AI model to know everything, I could give it access to a separate knowledge base containing relevant regional language information.

I began exploring regional language datasets, organizing the available information, and figuring out how to connect it to the application.

Eventually, I integrated five datasets containing more than **64,000 examples and contextual entries** into Kontho's retrieval system.

This changed how I approached the problem.

Rather than relying entirely on a general-purpose AI model, Kontho could now retrieve relevant regional language information and provide that context to the model when generating translations.

I hadn't trained a language model from scratch. Instead, I had built a knowledge layer that could help an existing model handle languages it might otherwise struggle with.

It was my first real experience understanding how techniques like RAG could make AI applications more useful for specific, underserved problems.

### Where Kontho Is Today

What started as my cousin's idea after an ordinary experience at a parlour has turned into a working AI-powered application.

Kontho currently focuses on translating regional languages into understandable Standard Bangla, with support for text and audio-based interaction.

There is still plenty of room for improvement. Regional language translation is difficult, and having a dataset doesn't automatically guarantee accurate translations. The system needs continuous testing, corrections, and feedback from people who actually speak these languages.

I've also started sharing Kontho with online communities to see whether other people find it useful. Some of the Reddit posts introducing the project have received over **10,000 views**.

That early response has encouraged me to keep developing it and get the application in front of more people.

---

## What I'm Building

My goal is to make Kontho incredibly simple.

Someone should be able to open the application, speak or type something in their regional language, receive an understandable translation, and listen to it.

No complicated settings. No technical knowledge required.

The current focus is:

- Translating supported regional languages into Standard Bangla.
- Improving dialect understanding using AI and regional language datasets.
- Supporting spoken input and audio translations.
- Making the experience accessible through a simple, mobile-friendly interface.

## What's Next?

I don't want Kontho to remain just a one-way translator.

Eventually, I want people to be able to translate Standard Bangla into regional dialects as well, making communication possible in both directions.

Other things I want to work on include:

- Expanding support for more regional languages across Bangladesh.
- Improving Chakma and Chittagonian translation quality.
- Better speech recognition for regional dialects.
- Allowing native speakers to correct translations and contribute language examples.
- Continuously improving the knowledge base through community feedback.

The long-term vision is simple: **someone from Dhaka should be able to understand someone from the Chittagong Hill Tracts, Sylhet, or any other region without language becoming an obstacle.**

I know getting there won't be easy. Regional languages are complex, datasets are limited, and AI still makes mistakes. But I think it's a problem worth working on.

## Try Kontho

**https://konthobd.lovable.app**

If you speak a regional language or dialect of Bangladesh, I'd genuinely appreciate you trying the application and sharing your feedback.

Especially if you speak Chakma or another language that isn't well represented in mainstream AI systems.

I want to build Kontho with the people who actually speak these languages.

---

**Built in Bangladesh, for Bangladesh. 🇧🇩**