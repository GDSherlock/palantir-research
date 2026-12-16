import {parentPort,workerData} from 'node:worker_threads'
import {tsImport} from 'tsx/esm/api'
const {evaluateJob}=await tsImport('./discovery.ts',import.meta.url)
parentPort.postMessage(evaluateJob(workerData))
