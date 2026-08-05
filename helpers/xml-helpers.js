function setOrUpdateElement(parent, elementName, value) {
  // Find existing element with the given name
  let existingEle = parent.find(node => node.node.nodeName === elementName);
  
  if (existingEle) {
      // If element exists, update its text content
      existingEle.txt(value);
  } else {
      // If element doesn't exist, create it and set text content
      parent.ele(elementName).txt(value);
  }
}

module.exports = {
  setOrUpdateElement
}