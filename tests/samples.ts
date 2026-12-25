/* Invented subtitles in the structure YouTube used on 24 December 2026. */

type Section = { title?: string; lines: [string, string][] }

const segment = ([timestamp, simpleText]: [string, string]) => ({
  macroMarkersPanelItemViewModel: {
    item: {
      timelineItemViewModel: {
        timestamp,
        contentItems: [{ transcriptSegmentViewModel: { simpleText, timestamp } }],
      },
    },
  },
})

export const answerWith = (sections: Section[]) => ({
  responseContext: {},
  content: {
    engagementPanelSectionListRenderer: {
      content: {
        sectionListRenderer: {
          contents: sections.map(({ title, lines }, index) => ({
            itemSectionRenderer: {
              contents: lines.map(segment),
              ...(title && {
                header: {
                  macroMarkersPanelItemViewModel: {
                    item: {
                      timelineChapterViewModel: { title: `Chapter ${index + 1}: ${title}` },
                    },
                  },
                },
              }),
            },
          })),
        },
      },
    },
  },
})

/** What YouTube answers for a video without subtitles. */
export const emptyAnswer = { responseContext: {}, trackingParams: 'CAAQ' }

export type Track = { languageCode: string; name: string; kind?: 'asr' }

export const videoScript = (id: string, title: string, tracks: Track[]) =>
  'var ytInitialPlayerResponse = ' +
  JSON.stringify({
    videoDetails: { videoId: id, title },
    ...(tracks.length && {
      captions: {
        playerCaptionsTracklistRenderer: {
          captionTracks: tracks.map(({ name, ...track }) => ({
            ...track,
            name: { simpleText: name },
          })),
          audioTracks: [{ defaultCaptionTrackIndex: 0 }],
          defaultAudioTrackIndex: 0,
        },
      },
    }),
  }) +
  ';var meta = document.createElement("meta");'

export const canal: Section[] = [
  {
    title: 'The problem with hills',
    lines: [
      ['0:04', '[music]'],
      ['0:06', 'Water runs downhill, and boats go with it. So if you want to take a boat'],
      ['0:12', 'over a hill, you need a way to climb without the water running off behind you.'],
      ['0:19', '(Laughter) For a long time the answer was to drag it. People hauled boats up wet'],
      [
        '0:27',
        'clay ramps with ropes and oxen, and quite a lot of good wooden boats broke on the way. [sighs]',
      ],
      ['0:35', 'Nobody enjoyed it, least of all the oxen.'],
    ],
  },
  {
    title: 'Two gates and a box',
    lines: [
      ['0:41', 'A lock is a box with a gate at each end. You float in at the bottom, close the'],
      ['0:48', 'gate behind you, and let water in from above.'],
      ['0:56', '>> Is it pumped? >> No, the water comes from uphill because it wants to.'],
    ],
  },
]

export const kanal: Section[] = [
  { lines: [['0:06', 'Wasser fließt bergab, und Boote fahren mit.']] },
]
