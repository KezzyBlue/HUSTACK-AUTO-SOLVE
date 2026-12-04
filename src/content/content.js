function content()
{
    console.log("CONTENT SCRIPT LOADED");

console.log("URL:", window.location.href);
console.log("Title:", document.title);

console.log("Links:", document.querySelectorAll("a").length);
}

export default content;