/* AudioWorklet: local mono capture in small batches; output is silent. */
class SpriqPronunciationCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buffer=new Float32Array(512);
    this.offset=0;
  }
  process(inputs) {
    const channels=inputs[0];
    if(!channels?.length)return true;
    const frames=channels[0].length;
    for(let i=0;i<frames;i++){
      let total=0;for(const channel of channels)total+=channel[i]||0;
      this.buffer[this.offset++]=total/channels.length;
      if(this.offset===this.buffer.length){
        this.port.postMessage(this.buffer,[this.buffer.buffer]);
        this.buffer=new Float32Array(512);this.offset=0;
      }
    }
    return true;
  }
}
registerProcessor('spriq-pronunciation-capture',SpriqPronunciationCapture);
