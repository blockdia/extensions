// Name: Text Example
// ID: blockdiaExample
// Description: A minimal example for extension development.
// By: Blockdia contributors
// License: MIT

(function (Scratch) {
  "use strict";

  class TextExample {
    getInfo() {
      return {
        id: "blockdiaExample",
        name: Scratch.translate({ id: "name", default: "Text Example" }),
        color1: "#477e67",
        blocks: [
          {
            opcode: "join",
            blockType: Scratch.BlockType.REPORTER,
            text: Scratch.translate({
              id: "join",
              default: "join [LEFT] and [RIGHT]",
            }),
            arguments: {
              LEFT: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "Hello, ",
              },
              RIGHT: {
                type: Scratch.ArgumentType.STRING,
                defaultValue: "Blockdia!",
              },
            },
          },
        ],
      };
    }

    join(args) {
      return (
        Scratch.Cast.toString(args.LEFT) + Scratch.Cast.toString(args.RIGHT)
      );
    }
  }

  Scratch.extensions.register(new TextExample());
})(Scratch);
