const { Shape, Text, Image } = require("../../api/client")
const {titleHeight} = require("../../constants")
const {buildFrame} = require("../../miro-helpers")

module.exports = async (params) => {
  const {board, project, property, brandColor, frames, logoUrl} = params;
  const titleText = `${property.name} - Cost Avoidance Report`
  const frame = await buildFrame({ board, frames, titleText, logoUrl})
  
  frames.push(frame)

  // Step 2: Add a blue rectangle across the frame's width
  const rectangle = await Shape.create(board.id, {
    geometry: {
      width: frame.geometry.width,
      height: titleHeight, 
    },
    position: {
      x: frame.position.x,
      y: frame.position.y - (frame.geometry.height / 2) + (frame.geometry.height * 0.25) + (titleHeight / 2), 
    },
    style: {
      borderOpacity: 1,
      fillColor: brandColor,
    },
  });

  // Step 3: Add centered text on the colored bar
  await Text.create(board.id, {
    data: { content: 'Cost Avoidance Report' },
    position: {
      x: frame.position.x,
      y: rectangle.position.y, 
    },
    geometry: {
      width: frame.geometry.width,
    },
    style: {
      fontSize: 96, 
      textAlign: 'center',
      color: '#ffffff',
    },
  });

  const texts = [
    property.name,
    property.address.street1 + (property.address.street2 ? `, ${property.address.street2}` : ""),
    `${property.address.city}, ${property.address.state} ${property.address.zip_code}`
  ];

  texts.forEach(async (line, index) => {
    await Text.create(board.id, {
      data: {content: line},
      position: {
        x: frame.position.x,
        y: rectangle.position.y + 140 + (index * 50),
      },
      geometry: {
        width: frame.geometry.width,
      },
      style: {
        fontSize: 44,
        textAlign: 'center',
        color: '#000000',
      },
    });
  });

  // TODO: Support dynamic logo
  const imageUrls = [...new Set([
    "https://d2t73b64o83fzh.cloudfront.net/images/logo.png",
    logoUrl,
  ])];

  imageUrls.forEach(async (url, index) => { // THIS should use normal files so it can scale. URLS are aspect ratio locked
    const image = await Image.create(board.id, {
      data: {url},
      geometry: {
        width: 300,
      },
      position: {
        x: frame.position.x - 300 + (index * 600),
        y: frame.position.y + (frame.geometry.height / 4),
      },
    });

    const savedImage = await Image.get(board.id, image.id)
    
    if (savedImage.geometry.width > 300) {
      await Image.update(board.id, image.id, {geometry: { width: 300 }})
    }
  

    // get image, set width to a maximum
  });

  // Step 6: Add today's date in the lower-left corner
  const today = new Date().toLocaleDateString();
  await Text.create(board.id, {
    data: {content: `${today}`},
    position: {
      x: frame.position.x + (frame.geometry.width / 2) - 270, // Adjusted for 10 pixel left margin
      y: frame.position.y + (frame.geometry.height / 2) - 32,
    },
    geometry: {
      width: 500,
    },
    style: {
      fontSize: 32,
      textAlign: 'right',
      color: '#000000',
    },
  });
}