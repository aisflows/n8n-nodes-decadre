import type {
  IDataObject,
  IExecuteFunctions,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
  JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { deCadreApiRequest, sleepMs } from './apiClient';

const LANGUAGE_OPTIONS = [
  { name: 'English (en)', value: 'en' },
  { name: 'Russian (ru)', value: 'ru' },
  { name: 'Arabic (ar)', value: 'ar' },
  { name: 'German (de)', value: 'de' },
  { name: 'Chinese (zh)', value: 'zh' },
  { name: 'Korean (ko)', value: 'ko' },
  { name: 'Portuguese (pt)', value: 'pt' },
  { name: 'French (fr)', value: 'fr' },
  { name: 'Spanish (es)', value: 'es' },
  { name: 'Japanese (ja)', value: 'ja' },
  { name: 'Hindi (hi)', value: 'hi' },
];

const ARTIFACT_OPTIONS = [
  { name: 'Creator Compact JSON (creator_compact.json)', value: 'creator_compact.json' },
  { name: 'Targets Router JSON (targets.json)', value: 'targets.json' },
  { name: 'Film Brief Markdown (film_brief.md)', value: 'film_brief.md' },
  { name: 'Human Summary Markdown (human_summary.md)', value: 'human_summary.md' },
  { name: 'All Prompts Markdown — Pro (prompts.md)', value: 'prompts.md' },
  { name: 'Prompts Batch Text (prompts_batch.txt)', value: 'prompts_batch.txt' },
  { name: 'AV Script CSV (av_script.csv)', value: 'av_script.csv' },
  { name: 'AV Script Markdown (av_script.md)', value: 'av_script.md' },
  { name: 'Subtitles SRT (subtitles.srt)', value: 'subtitles.srt' },
  { name: 'Color 3D LUT (look_match.cube)', value: 'look_match.cube' },
  { name: 'Markers CSV (markers.csv)', value: 'markers.csv' },
  { name: 'Blender 3D Previs Handoff — Pro (previs_handoff.json)', value: 'previs_handoff.json' },
  { name: 'Premiere Pro XML — Pro (timeline_premiere.xml)', value: 'timeline_premiere.xml' },
  { name: 'Final Cut / Resolve FCPXML — Pro (timeline.fcpxml)', value: 'timeline.fcpxml' },
  { name: 'CMX3600 EDL — Pro (timeline.edl)', value: 'timeline.edl' },
  { name: 'HyperFrames Storyboard JSON (hyperframes_storyboard.json)', value: 'hyperframes_storyboard.json' },
  { name: 'HyperFrames Storyboard MD (hyperframes_storyboard.md)', value: 'hyperframes_storyboard.md' },
  { name: 'Remotion Timeline JSON (remotion_timeline.json)', value: 'remotion_timeline.json' },
  { name: 'Agent Contract JSON (agent_contract.json)', value: 'agent_contract.json' },
  { name: 'Bundle Manifest JSON (bundle_manifest.json)', value: 'bundle_manifest.json' },
  { name: 'Export Manifest JSON (export_manifest.json)', value: 'export_manifest.json' },
];

const SAFE_JOB_ID_RE = /^[A-Za-z0-9_-]{4,128}$/;

export class DeCadre implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'DeCadre',
    name: 'deCadre',
    icon: {
      light: 'file:decadre.svg',
      dark: 'file:decadre.dark.svg',
    },
    group: ['transform'],
    version: 1,
    subtitle: '={{$parameter["resource"] + ": " + $parameter["operation"]}}',
    description:
      'Analyze videos into AI prompts (Image, Video, Audio, Ref Swap), .cube LUTs, storyboards, and CapCut/Resolve/Premiere/Blender timelines',
    defaults: {
      name: 'DeCadre',
    },
    usableAsTool: true,
    inputs: [NodeConnectionTypes.Main],
    outputs: [NodeConnectionTypes.Main],
    credentials: [
      {
        name: 'deCadreApi',
        required: true,
      },
    ],
    properties: [
      {
        displayName: 'Resource',
        name: 'resource',
        type: 'options',
        noDataExpression: true,
        options: [
          {
            name: 'Analysis',
            value: 'analysis',
            description: 'Start, poll, upgrade, retrieve, list, or cancel DeCadre video breakdowns',
          },
          {
            name: 'Artifact',
            value: 'artifact',
            description: 'Read structured prompts, color LUTs, scripts, and editor timelines from a completed job',
          },
        ],
        default: 'analysis',
      },

      // --- Analysis Operations ---
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: { show: { resource: ['analysis'] } },
        options: [
          {
            name: 'Analyze Video (Start & Wait)',
            value: 'analyzeAndWait',
            description: 'Start analysis from a public HTTPS video URL, poll until finished, and return the full result',
            action: 'Analyze video and wait for result',
          },
          {
            name: 'Start',
            value: 'start',
            description: 'Start an asynchronous video breakdown job and return its job ID immediately',
            action: 'Start a video analysis',
          },
          {
            name: 'Get Status',
            value: 'getStatus',
            description: 'Check current progress and stage for a running or completed job',
            action: 'Get analysis status',
          },
          {
            name: 'Get Result',
            value: 'getResult',
            description: 'Retrieve completed breakdown digest, scenes, prompts, and download URLs',
            action: 'Get completed analysis result',
          },
          {
            name: 'Upgrade to Pro',
            value: 'upgrade',
            description: 'Upgrade a completed URL-based Standard job to Pro Deep for +1 credit',
            action: 'Upgrade analysis to Pro Deep',
          },
          {
            name: 'List Recent',
            value: 'listRecent',
            description: 'List recent video breakdowns from your DeCadre library',
            action: 'List recent analyses',
          },
          {
            name: 'Cancel / Archive',
            value: 'delete',
            description: 'Cancel an active job (auto-refunding credits) or archive a finished job',
            action: 'Cancel or archive an analysis',
          },
        ],
        default: 'analyzeAndWait',
      },

      // --- Artifact Operations ---
      {
        displayName: 'Operation',
        name: 'operation',
        type: 'options',
        noDataExpression: true,
        displayOptions: { show: { resource: ['artifact'] } },
        options: [
          {
            name: 'Read',
            value: 'read',
            description: 'Read a structured file (JSON, Markdown, LUT, SRT, XML, FCPXML, Blender Previs)',
            action: 'Read an analysis artifact',
          },
        ],
        default: 'read',
      },

      // --- Start / Analyze & Wait Fields ---
      {
        displayName: 'Video URL',
        name: 'sourceUrl',
        type: 'string',
        required: true,
        default: '',
        placeholder: 'https://www.youtube.com/watch?v=... or public Drive/Dropbox/MP4 URL',
        description: 'Public HTTPS video URL (up to 3.5 min / 210s / 200 MB). Private IPs and HTTP links are blocked.',
        displayOptions: {
          show: {
            resource: ['analysis'],
            operation: ['analyzeAndWait', 'start'],
          },
        },
      },
      {
        displayName: 'Mode',
        name: 'preset',
        type: 'options',
        required: true,
        options: [
          {
            name: 'Standard (1 Credit)',
            value: 'standard',
            description: 'Full structural breakdown, Image/Audio prompts, Scene 1 Pro teaser, LUT, SRT, CapCut/HyperFrames/Remotion',
          },
          {
            name: 'Pro Deep (2 Credits)',
            value: 'pro',
            description: 'Adds full Video Motion & Ref Swap prompts, Frames+Prompts ZIP, Resolve/Premiere/FCP XML, and Blender 3D Previs',
          },
        ],
        default: 'standard',
        description: 'Analysis tier to run. Standard spends 1 credit; Pro Deep spends 2 credits.',
        displayOptions: {
          show: {
            resource: ['analysis'],
            operation: ['analyzeAndWait', 'start'],
          },
        },
      },
      {
        displayName: 'Report Language',
        name: 'language',
        type: 'options',
        required: true,
        options: LANGUAGE_OPTIONS,
        default: 'en',
        description: 'Output language for the breakdown summary and notes (AI generation prompts stay in English).',
        displayOptions: {
          show: {
            resource: ['analysis'],
            operation: ['analyzeAndWait', 'start'],
          },
        },
      },
      {
        displayName: 'Additional Options',
        name: 'additionalOptions',
        type: 'collection',
        placeholder: 'Add Option',
        default: {},
        displayOptions: {
          show: {
            resource: ['analysis'],
            operation: ['analyzeAndWait', 'start'],
          },
        },
        options: [
          {
            displayName: 'Idempotency Key',
            name: 'idempotencyKey',
            type: 'string',
            default: '',
            placeholder: 'workflow-run-2026-001',
            description: 'Optional 8-128 char key (A-Za-z0-9._:-) to safely deduplicate retries without double-charging.',
          },
          {
            displayName: 'Max Total Wait (Seconds)',
            name: 'maxTotalWaitSec',
            type: 'number',
            typeOptions: { minValue: 20, maxValue: 600 },
            default: 240,
            description: 'Used by Analyze Video (Start & Wait): maximum total seconds to poll before returning status.',
          },
          {
            displayName: 'Poll Interval (Seconds)',
            name: 'pollIntervalSec',
            type: 'number',
            typeOptions: { minValue: 3, maxValue: 20 },
            default: 5,
            description: 'Used by Analyze Video (Start & Wait): delay between status checks.',
          },
        ],
      },

      // --- Job ID Field ---
      {
        displayName: 'Job ID',
        name: 'jobId',
        type: 'string',
        required: true,
        default: '',
        placeholder: 'job-...',
        description: 'Job ID returned by Start or List Recent.',
        displayOptions: {
          show: {
            resource: ['analysis'],
            operation: ['getStatus', 'getResult', 'upgrade', 'delete'],
          },
        },
      },
      {
        displayName: 'Job ID',
        name: 'jobId',
        type: 'string',
        required: true,
        default: '',
        placeholder: 'job-...',
        description: 'Completed DeCadre job ID.',
        displayOptions: {
          show: {
            resource: ['artifact'],
            operation: ['read'],
          },
        },
      },

      // --- Upgrade Additional Options ---
      {
        displayName: 'Additional Options',
        name: 'upgradeOptions',
        type: 'collection',
        placeholder: 'Add Option',
        default: {},
        displayOptions: {
          show: {
            resource: ['analysis'],
            operation: ['upgrade'],
          },
        },
        options: [
          {
            displayName: 'Report Language',
            name: 'language',
            type: 'options',
            options: LANGUAGE_OPTIONS,
            default: 'en',
          },
          {
            displayName: 'Idempotency Key',
            name: 'idempotencyKey',
            type: 'string',
            default: '',
            placeholder: 'upgrade-2026-001',
          },
        ],
      },

      // --- Delete Additional Options ---
      {
        displayName: 'Additional Options',
        name: 'deleteOptions',
        type: 'collection',
        placeholder: 'Add Option',
        default: {},
        displayOptions: {
          show: {
            resource: ['analysis'],
            operation: ['delete'],
          },
        },
        options: [
          {
            displayName: 'Archive Only',
            name: 'archive',
            type: 'boolean',
            default: false,
            description: 'Whether to soft-archive a completed job instead of cancelling an active job',
          },
        ],
      },

      // --- Artifact Read ---
      {
        displayName: 'Artifact',
        name: 'artifact',
        type: 'options',
        required: true,
        options: ARTIFACT_OPTIONS,
        default: 'creator_compact.json',
        description: 'Structured output file to download from the completed analysis.',
        displayOptions: {
          show: {
            resource: ['artifact'],
            operation: ['read'],
          },
        },
      },
    ],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const returnData: INodeExecutionData[] = [];

    for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
      try {
        const resource = this.getNodeParameter('resource', itemIndex) as string;
        const operation = this.getNodeParameter('operation', itemIndex) as string;
        let responseData: IDataObject;

        if (resource === 'analysis') {
          if (operation === 'start' || operation === 'analyzeAndWait') {
            const sourceUrl = (this.getNodeParameter('sourceUrl', itemIndex) as string).trim();
            if (!sourceUrl.startsWith('https://')) {
              throw new NodeOperationError(
                this.getNode(),
                'Video URL must be a public https:// URL.',
                { itemIndex },
              );
            }
            const preset = this.getNodeParameter('preset', itemIndex) as string;
            const language = this.getNodeParameter('language', itemIndex) as string;
            const extra = (this.getNodeParameter('additionalOptions', itemIndex, {}) as IDataObject) || {};
            const idempotencyKey = String(extra.idempotencyKey || '').trim();

            const payload: IDataObject = {
              video_url: sourceUrl,
              preset: preset === 'pro' ? 'pro' : 'fast_express',
              whole_video: preset !== 'pro',
              language,
            };
            if (idempotencyKey) {
              payload.idempotency_key = idempotencyKey;
            }

            const started = await deCadreApiRequest(this, {
              method: 'POST',
              path: '/analyze',
              body: payload,
              idempotencyKey: idempotencyKey || undefined,
              itemIndex,
              timeoutMs: 30000,
            });

            if (operation === 'start') {
              responseData = started;
            } else {
              const jobId = String(started.job_id || started.session_id || '').trim();
              if (!jobId || !SAFE_JOB_ID_RE.test(jobId)) {
                throw new NodeOperationError(
                  this.getNode(),
                  'DeCadre /analyze did not return a valid job_id.',
                  { itemIndex },
                );
              }
              const maxWaitSec = Math.max(20, Math.min(600, Number(extra.maxTotalWaitSec ?? 240)));
              const pollMs = Math.max(3, Math.min(20, Number(extra.pollIntervalSec ?? 5))) * 1000;
              const deadline = Date.now() + maxWaitSec * 1000;

              let lastStatus: IDataObject = started;
              let statusText = String(started.status || 'QUEUED').toUpperCase();

              while (!['COMPLETED', 'FAILED', 'CANCELLED'].includes(statusText) && Date.now() < deadline) {
                await sleepMs(Math.min(pollMs, Math.max(1000, deadline - Date.now())));
                lastStatus = await deCadreApiRequest(this, {
                  method: 'GET',
                  path: `/jobs/${encodeURIComponent(jobId)}`,
                  itemIndex,
                });
                statusText = String(lastStatus.status || '').toUpperCase();
              }

              if (statusText === 'COMPLETED') {
                responseData = await deCadreApiRequest(this, {
                  method: 'GET',
                  path: `/jobs/${encodeURIComponent(jobId)}/result`,
                  itemIndex,
                  timeoutMs: 45000,
                });
              } else if (statusText === 'FAILED' || statusText === 'CANCELLED') {
                throw new NodeOperationError(
                  this.getNode(),
                  `DeCadre analysis ${statusText}: ${String(lastStatus.error || lastStatus.message || jobId)}`,
                  { itemIndex },
                );
              } else {
                responseData = {
                  ...lastStatus,
                  job_id: jobId,
                  timed_out_waiting: true,
                  note: 'Job is still running on DeCadre. Poll with Get Status using job_id.',
                };
              }
            }
          } else if (operation === 'getStatus') {
            const jobId = (this.getNodeParameter('jobId', itemIndex) as string).trim();
            if (!SAFE_JOB_ID_RE.test(jobId)) {
              throw new NodeOperationError(this.getNode(), 'Invalid Job ID format.', { itemIndex });
            }
            responseData = await deCadreApiRequest(this, {
              method: 'GET',
              path: `/jobs/${encodeURIComponent(jobId)}`,
              itemIndex,
            });
          } else if (operation === 'getResult') {
            const jobId = (this.getNodeParameter('jobId', itemIndex) as string).trim();
            if (!SAFE_JOB_ID_RE.test(jobId)) {
              throw new NodeOperationError(this.getNode(), 'Invalid Job ID format.', { itemIndex });
            }
            responseData = await deCadreApiRequest(this, {
              method: 'GET',
              path: `/jobs/${encodeURIComponent(jobId)}/result`,
              itemIndex,
              timeoutMs: 45000,
            });
          } else if (operation === 'upgrade') {
            const jobId = (this.getNodeParameter('jobId', itemIndex) as string).trim();
            if (!SAFE_JOB_ID_RE.test(jobId)) {
              throw new NodeOperationError(this.getNode(), 'Invalid Job ID format.', { itemIndex });
            }
            const upOpts = (this.getNodeParameter('upgradeOptions', itemIndex, {}) as IDataObject) || {};
            const idempotencyKey = String(upOpts.idempotencyKey || '').trim();
            const body: IDataObject = {};
            if (upOpts.language) {
              body.language = String(upOpts.language);
            }
            if (idempotencyKey) {
              body.idempotency_key = idempotencyKey;
            }
            responseData = await deCadreApiRequest(this, {
              method: 'POST',
              path: `/jobs/${encodeURIComponent(jobId)}/upgrade`,
              body,
              idempotencyKey: idempotencyKey || undefined,
              itemIndex,
            });
          } else if (operation === 'listRecent') {
            responseData = await deCadreApiRequest(this, {
              method: 'GET',
              path: '/jobs',
              itemIndex,
            });
          } else if (operation === 'delete') {
            const jobId = (this.getNodeParameter('jobId', itemIndex) as string).trim();
            if (!SAFE_JOB_ID_RE.test(jobId)) {
              throw new NodeOperationError(this.getNode(), 'Invalid Job ID format.', { itemIndex });
            }
            const delOpts = (this.getNodeParameter('deleteOptions', itemIndex, {}) as IDataObject) || {};
            const qs: IDataObject = delOpts.archive ? { archive: '1' } : {};
            responseData = await deCadreApiRequest(this, {
              method: 'DELETE',
              path: `/jobs/${encodeURIComponent(jobId)}`,
              qs,
              itemIndex,
            });
          } else {
            throw new NodeOperationError(this.getNode(), `Unsupported analysis operation: ${operation}`, { itemIndex });
          }
        } else if (resource === 'artifact') {
          if (operation === 'read') {
            const jobId = (this.getNodeParameter('jobId', itemIndex) as string).trim();
            if (!SAFE_JOB_ID_RE.test(jobId)) {
              throw new NodeOperationError(this.getNode(), 'Invalid Job ID format.', { itemIndex });
            }
            const artifact = this.getNodeParameter('artifact', itemIndex) as string;
            const isJsonArtifact = artifact.endsWith('.json');
            const raw = await deCadreApiRequest(this, {
              method: 'GET',
              path: `/jobs/${encodeURIComponent(jobId)}/artifacts/${artifact}`,
              expectText: !isJsonArtifact,
              itemIndex,
              timeoutMs: 45000,
            });
            responseData = isJsonArtifact ? raw : { job_id: jobId, artifact, text: String(raw.content ?? '') };
          } else {
            throw new NodeOperationError(this.getNode(), `Unsupported artifact operation: ${operation}`, { itemIndex });
          }
        } else {
          throw new NodeOperationError(this.getNode(), `Unsupported resource: ${resource}`, { itemIndex });
        }

        returnData.push({
          json: responseData,
          pairedItem: { item: itemIndex },
        });
      } catch (error) {
        if (this.continueOnFail()) {
          returnData.push({
            json: {
              error: error instanceof Error ? error.message : String(error),
            },
            pairedItem: { item: itemIndex },
          });
          continue;
        }
        if (error instanceof NodeOperationError) {
          throw new NodeOperationError(this.getNode(), error.message, { itemIndex });
        }
        throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex });
      }
    }

    return [returnData];
  }
}
