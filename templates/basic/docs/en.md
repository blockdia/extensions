# Text Example

This development template is excluded from the production catalog. It provides one text reporter:

```text
join [LEFT] and [RIGHT]
```

Enter `Hello, ` and `Blockdia!` to get `Hello, Blockdia!`.

## Behavior and compatibility

- Inputs such as numbers are converted to text using `Scratch.Cast.toString`.
- It does not access the network, page or VM internals.
- The template declares sprite and stage support. This does not guarantee compatibility with other target types.
- Projects using this extension need an editor that supports extensions loaded by URL.

## Translation

English source strings live in the code. Simplified Chinese translations are maintained in `locales/runtime.json` in the package root.
