// src/snip/handOver.ts
/**
* The picture's way from the snip window to the chat window. A bridge message is
* too small for one, so it goes over a channel between Mochi's windows, which load
* from one origin in one session. Nothing is written to a file on the way.
*
* The chat window may be closed: it asks for a picture when it opens. The snip
* window keeps the picture until the chat window says that it has it.
*/
var CHANNEL = "mochi:snip";
/** Give *picture* to the chat window. Returns what ends the offer. */
function offerPicture(picture, onTaken) {
	const channel = new BroadcastChannel(CHANNEL);
	const id = Date.now();
	const offer = () => channel.postMessage({
		picture,
		id
	});
	channel.onmessage = ({ data }) => {
		if ("ask" in data) offer();
		else if ("took" in data && data.took === id) {
			channel.close();
			onTaken();
		}
	};
	offer();
	return () => channel.close();
}
/** Hear each picture once. Returns what ends it. */
function takePictures(onPicture) {
	const channel = new BroadcastChannel(CHANNEL);
	let last = 0;
	channel.onmessage = ({ data }) => {
		if (!("picture" in data)) return;
		channel.postMessage({ took: data.id });
		if (data.id === last) return;
		last = data.id;
		onPicture(new File([data.picture], `snip-${data.id}.png`, { type: "image/png" }));
	};
	channel.postMessage({ ask: true });
	return () => channel.close();
}
export { takePictures as n, offerPicture as t };
