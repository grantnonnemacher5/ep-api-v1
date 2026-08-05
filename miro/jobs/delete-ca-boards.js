const {list, delteBoard} = require("../api/boards")

async function main() {
  const boards = await list()
  console.log(boards)
  for (let board of boards) {
    // deleteBoard(board.id)
  }
}

main()