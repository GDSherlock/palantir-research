import {evaluateJob} from '../server/discovery'
self.onmessage=event=>self.postMessage(evaluateJob(event.data))
