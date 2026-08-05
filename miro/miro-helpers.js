const { getSignedLink } = require("../s3/client");
const { Frame, Shape, Text, Image } = require("./api/client")
const {slideHeaderHeight} = require("./constants")

async function addLogo() {
  //TODO
}

async function createHeaderWithText({board, frame, brandColor, titleText}) {
  const rectangle = await Shape.create(board.id, {
    geometry: {
      width: frame.geometry.width,
      height: slideHeaderHeight,
    },
    position: {
      x: frame.position.x,
      y: frame.position.y - (frame.geometry.height / 2) + (slideHeaderHeight / 2),  // Positioned at the top of the frame
    },
    style: {
      borderOpacity: 1,
      fillColor: brandColor,
    },
  });

  await Text.create(board.id, {
    data: { content: titleText },
    position: {
      x: frame.position.x,
      y: rectangle.position.y,  // Centered text vertically on the rectangle
    },
    geometry: {
      width: frame.geometry.width,
    },
    style: {
      fontSize: 96,  // Increased font size to 72
      textAlign: 'center',
      color: '#ffffff',
    },
  });

  return rectangle;
}

function buildFrame({board, frames, titleText}) {
  const frameIndex = frames.length;
  const row = Math.floor(frameIndex / 5);
  const col = frameIndex % 5;

  return Frame.create(board.id, {
    data: {
      title: `${frameIndex + 1}. ${titleText}`,
    },
    geometry: {
      width: 1920,
      height: 1080,
    },
    position: {
      x: col * 2000,  // Position frames horizontally
      y: row * 1300   // Position frames vertically
    },
    style: {
      fillColor: '#ffffff',
    },
  });
}

function getTextColor(cellValue, energy_unit, invert) {
  const red = invert ? '#009900' : '#cc0000';
  const green = invert ? '#cc0000' : '#009900';
  if (`${cellValue}`.startsWith('-')) {
    return red;
  } else if (cellValue === '$0.00' || cellValue === '0.00 Lb' || cellValue === `0.00 ${energy_unit}`) {
    return '#000000';
  } else {
    return green;
  }
}

async function applyLogo({board, frame, logoUrl}) {

  let image =  await Image.create(board.id, {
    data: {url: logoUrl},
    geometry: {
      height: 90,
    },
  });

  image = await Image.update(board.id, image.id, {position: 
    { 
      x: frame ? frame.position.x + (frame.geometry.width / 2) - (image.geometry.width / 2) - 25 : 0,
      y: frame ? frame.position.y + (frame.geometry.height / 2) - (image.geometry.height / 2) - 10: 0 
    }
  })
    
  return image
  // todo - update image position based on height
}

module.exports = {
  createHeaderWithText,
  buildFrame,
  applyLogo,
  getTextColor
}