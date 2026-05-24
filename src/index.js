/**
 * CupManager API SDK
 * A lightweight, zero-dependency SDK to fetch and extract tournament match scores,
 * divisions, stages, categories, and arena info from CupManager tournaments.
 */

export class CupManagerAPI {
  /**
   * Initialize the CupManager API SDK.
   * @param {Object} options
   * @param {string} [options.subdomain] - The CupManager subdomain (e.g. 'ystacupen')
   * @param {string} [options.baseUrl] - A full URL override (e.g. 'https://ystacupen.cupmanager.net')
   */
  constructor({ subdomain, baseUrl } = {}) {
    if (baseUrl) {
      this.baseUrl = baseUrl.replace(/\/$/, '');
    } else if (subdomain) {
      this.baseUrl = `https://${subdomain}.cupmanager.net`;
    } else {
      throw new Error('You must provide either a "subdomain" or a "baseUrl" to construct CupManagerAPI.');
    }
  }

  /**
   * Internal helper to make an API call to CupManager results_api.
   * @private
   */
  async _call(callQuery, tournamentId = null, lang = 'sv') {
    const params = new URLSearchParams();
    params.append('call', callQuery);
    params.append('lang', lang);
    if (tournamentId) {
      params.append('tournamentId', tournamentId.toString());
    }

    const url = `${this.baseUrl}/rest/results_api/call?${params.toString()}`;

    const headers = {
      'Accept': 'application/json, text/html, */*',
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:149.0) Gecko/20100101 Firefox/149.0'
    };

    try {
      const response = await fetch(url, { headers });
      if (!response.ok) {
        throw new Error(`CupManager API call failed with status: ${response.status} ${response.statusText}`);
      }
      return await response.json();
    } catch (error) {
      throw new Error(`Failed to fetch from CupManager API: ${error.message}`);
    }
  }

  /**
   * Safely resolves a localized string.
   * @private
   */
  _resolveLangString(obj, lang = 'sv') {
    if (!obj) return '';
    if (typeof obj === 'string') return obj;
    if (typeof obj === 'object') {
      if (obj[lang]) return obj[lang];
      if (obj['en']) return obj['en'];
      // Fallback to first available value
      const keys = Object.keys(obj);
      if (keys.length > 0) return obj[keys[0]];
    }
    return String(obj);
  }

  /**
   * Helper to retrieve a nested entity using its href reference.
   * @private
   */
  _getEntity(href, responses) {
    if (!href || !responses) return null;
    const item = responses[href];
    return item ? item.entity : null;
  }

  /**
   * Parse a raw match entity and resolve its references to produce a fully populated match structure.
   * @private
   */
  _parseMatch(match, responses, lang = 'sv') {
    if (!match) return null;

    const matchId = match.id;
    const matchNr = match.matchNr;
    const start = match.start;
    const end = match.end;
    const duration = match.duration;
    const finished = match.finished || false;
    const live = match.live || false;

    // 1. Resolve Arena
    let arena = null;
    const arenaRef = match.arena?.href;
    if (arenaRef) {
      const arenaEntity = this._getEntity(arenaRef, responses);
      if (arenaEntity) {
        arena = {
          id: arenaEntity.id,
          name: arenaEntity.completeName || arenaEntity.fieldName,
          fieldName: arenaEntity.fieldName,
          liveScreenUrl: arenaEntity.liveScreenUrl
        };
      }
    }

    // 2. Resolve Division / Group
    let division = null;
    const divRef = match.division?.href;
    if (divRef) {
      const divEntity = this._getEntity(divRef, responses);
      if (divEntity) {
        division = {
          id: divEntity.id,
          name: this._resolveLangString(divEntity.name, lang)
        };
      }
    }

    // 3. Resolve Stage
    let stage = null;
    const stageRef = match.stage?.href;
    if (stageRef) {
      const stageEntity = this._getEntity(stageRef, responses);
      if (stageEntity) {
        // Resolve stage name which is a $name href
        let stageName = null;
        const stageNameRef = stageEntity.name?.href;
        if (stageNameRef) {
          stageName = this._getEntity(stageNameRef, responses);
        }
        if (!stageName) {
          stageName = `Stage ${stageEntity.id}`;
        }

        stage = {
          id: stageEntity.id,
          name: stageName,
          type: stageEntity.type
        };
      }
    }

    // 4. Resolve Category / Age Group (often referenced from stage or team)
    let category = null;
    let categoryRef = stageRef ? this._getEntity(stageRef, responses)?.category?.href : null;
    if (categoryRef) {
      const catEntity = this._getEntity(categoryRef, responses);
      if (catEntity) {
        category = {
          id: catEntity.id,
          name: catEntity.name,
          shortName: catEntity.shortName,
          gender: catEntity.gender,
          age: catEntity.age
        };
      }
    }

    // 5. Resolve Home Actor & Team details
    let home = null;
    const homeActorRef = match.home?.href;
    if (homeActorRef) {
      const homeActor = this._getEntity(homeActorRef, responses);
      if (homeActor) {
        const teamRef = homeActor.team?.href;
        const teamEntity = teamRef ? this._getEntity(teamRef, responses) : null;

        home = {
          actorId: homeActor.id,
          name: this._resolveLangString(homeActor.name, lang),
          teamId: teamEntity?.id || homeActor.id,
          fullName: teamEntity?.name?.fullName || this._resolveLangString(homeActor.name, lang),
          clubName: teamEntity?.name?.clubName || null
        };

        // Fallback category if we couldn't resolve it from Stage
        if (!category && teamEntity?.category?.href) {
          const catEntity = this._getEntity(teamEntity.category.href, responses);
          if (catEntity) {
            category = {
              id: catEntity.id,
              name: catEntity.name,
              shortName: catEntity.shortName,
              gender: catEntity.gender,
              age: catEntity.age
            };
          }
        }
      }
    }

    // 6. Resolve Away Actor & Team details
    let away = null;
    const awayActorRef = match.away?.href;
    if (awayActorRef) {
      const awayActor = this._getEntity(awayActorRef, responses);
      if (awayActor) {
        const teamRef = awayActor.team?.href;
        const teamEntity = teamRef ? this._getEntity(teamRef, responses) : null;

        away = {
          actorId: awayActor.id,
          name: this._resolveLangString(awayActor.name, lang),
          teamId: teamEntity?.id || awayActor.id,
          fullName: teamEntity?.name?.fullName || this._resolveLangString(awayActor.name, lang),
          clubName: teamEntity?.name?.clubName || null
        };
      }
    }

    // 7. Resolve Score and Result Details
    let result = null;
    const resultRef = match.result?.href;
    if (resultRef) {
      const resultEntity = this._getEntity(resultRef, responses);
      if (resultEntity) {
        result = {
          finished: resultEntity.finished || false,
          homeGoals: resultEntity.homeGoals,
          awayGoals: resultEntity.awayGoals,
          homePoints: resultEntity.homePoints,
          awayPoints: resultEntity.awayPoints,
          walkover: resultEntity.walkover || false,
          penalties: resultEntity.penalties || false,
          homeState: resultEntity.homeState,
          awayState: resultEntity.awayState,
          periodScores: (resultEntity.periodScores || []).map(ps => ({
            homeGoals: ps.homeGoals,
            awayGoals: ps.awayGoals
          }))
        };
      }
    }

    return {
      id: matchId,
      matchNr,
      start,
      end,
      duration,
      finished,
      live,
      arena,
      division,
      stage,
      category,
      home,
      away,
      result
    };
  }

  /**
   * Fetches a single paginated window of matches.
   * @param {number|string} tournamentId - The CupManager tournament ID (e.g. 76619222)
   * @param {Object} [options]
   * @param {number} [options.limit=35] - Limit of matches to return (max is usually 35-50 depending on backend)
   * @param {number} [options.offset=0] - Offset for pagination
   * @param {string} [options.lang='sv'] - Language for response translation
   * @returns {Promise<{ matches: Array, rawResponses: Object }>}
   */
  async getMatchesByWindow(tournamentId, { limit = 35, offset = 0, lang = 'sv' } = {}) {
    const callQuery = `MatchWindow({limit:${limit},offset:${offset},tournamentId:${tournamentId}}){matches:[{... on Match:{arena:{},away:{team:{club:{nation:{}}}},division:{category:{},stage:{name:{}}},home:{team:{club:{nation:{}}}},result:{},roundName:{},video:{}}}]}`;
    
    const data = await this._call(callQuery, tournamentId, lang);
    const responses = data?.responses || {};

    const mwKey = `MatchWindow({limit:${limit},offset:${offset},tournamentId:${tournamentId}})`;
    const mwEntity = this._getEntity(mwKey, responses);
    const matchRefs = mwEntity?.matches || [];

    const matches = matchRefs
      .map(ref => {
        const rawMatch = this._getEntity(ref.href, responses);
        return this._parseMatch(rawMatch, responses, lang);
      })
      .filter(Boolean);

    return {
      matches,
      rawResponses: responses
    };
  }

  /**
   * Automatically paginates and fetches all matches in the tournament.
   * @param {number|string} tournamentId - The CupManager tournament ID
   * @param {Object} [options]
   * @param {number} [options.limit=50] - Number of items to query per page (higher saves requests)
   * @param {string} [options.lang='sv'] - Translation language
   * @returns {Promise<Array>} List of fully resolved match objects
   */
  async getAllMatches(tournamentId, { limit = 50, lang = 'sv' } = {}) {
    let offset = 0;
    let allMatches = [];
    let hasMore = true;

    while (hasMore) {
      const { matches } = await this.getMatchesByWindow(tournamentId, { limit, offset, lang });
      if (matches.length === 0) {
        hasMore = false;
      } else {
        allMatches.push(...matches);
        offset += limit;
        // If we retrieved fewer matches than the limit, we've reached the end
        if (matches.length < limit) {
          hasMore = false;
        }
      }
    }

    return allMatches;
  }

  /**
   * Fetches coming, finished, and live matches grouped together from the Tournament overview.
   * @param {number|string} tournamentId - The CupManager tournament ID
   * @param {Object} [options]
   * @param {string} [options.lang='sv'] - Translation language
   * @returns {Promise<{ comingMatches: Array, finishedMatches: Array, liveMatches: Array }>}
   */
  async getMatchesByStatus(tournamentId, { lang = 'sv' } = {}) {
    const callQuery = `Tournament({id:${tournamentId}}){comingMatches:[{... on Match:{arena:{},away:{team:{club:{nation:{}}}},division:{category:{},stage:{name:{}}},home:{team:{club:{nation:{}}}},protests:[{}],result:{},roundName:{},stage:{},video:{}}}] ,finishedMatches:[{... on Match:{arena:{},away:{team:{club:{nation:{}}}},division:{category:{},stage:{name:{}}},home:{team:{club:{nation:{}}}},protests:[{}],result:{},roundName:{},stage:{},video:{}}}] ,liveMatches:[{... on Match:{arena:{},away:{team:{club:{nation:{}}}},division:{category:{},stage:{name:{}}},home:{team:{club:{nation:{}}}},protests:[{}],result:{},roundName:{},stage:{},video:{}}}]}`;
    
    const data = await this._call(callQuery, tournamentId, lang);
    const responses = data?.responses || {};

    const tKey = `Tournament({id:${tournamentId}})`;
    const tEntity = this._getEntity(tKey, responses);

    const parseRefs = (refsField) => {
      if (!refsField) return [];
      const refs = refsField.href ? this._getEntity(refsField.href, responses) : refsField;
      if (!Array.isArray(refs)) return [];
      return refs
        .map(ref => {
          const rawMatch = this._getEntity(ref.href, responses);
          return this._parseMatch(rawMatch, responses, lang);
        })
        .filter(Boolean);
    };

    return {
      comingMatches: parseRefs(tEntity?.comingMatches),
      finishedMatches: parseRefs(tEntity?.finishedMatches),
      liveMatches: parseRefs(tEntity?.liveMatches)
    };
  }

  /**
   * Get basic tournament information including arenas, days, and categories.
   * @param {number|string} tournamentId - The CupManager tournament ID
   * @param {Object} [options]
   * @param {string} [options.lang='sv'] - Translation language
   * @returns {Promise<Object>}
   */
  async getTournamentInfo(tournamentId, { lang = 'sv' } = {}) {
    const callQuery = `Tournament({id:${tournamentId}}){arenas:[{}],days:[{}],lotCategories:[{stages:[{name:{}}]}],matchData:[]}`;
    
    const data = await this._call(callQuery, tournamentId, lang);
    const responses = data?.responses || {};

    const tKey = `Tournament({id:${tournamentId}})`;
    const tEntity = this._getEntity(tKey, responses);

    if (!tEntity) {
      throw new Error(`Tournament with ID ${tournamentId} not found in CupManager response.`);
    }

    // Resolve Arenas
    const arenasRef = tEntity.arenas?.href;
    const arenasList = arenasRef ? this._getEntity(arenasRef, responses) : [];
    const arenas = (Array.isArray(arenasList) ? arenasList : []).map(ref => {
      const arena = this._getEntity(ref.href, responses);
      return arena ? {
        id: arena.id,
        name: arena.completeName || arena.fieldName,
        fieldName: arena.fieldName,
        liveScreenUrl: arena.liveScreenUrl
      } : null;
    }).filter(Boolean);

    // Resolve Categories
    const lotCatRef = tEntity.lotCategories?.href;
    const lotCatList = lotCatRef ? this._getEntity(lotCatRef, responses) : [];
    const categories = (Array.isArray(lotCatList) ? lotCatList : []).map(ref => {
      const cat = this._getEntity(ref.href, responses);
      if (!cat) return null;

      // Resolve category stages
      const stagesRef = cat.stages?.href;
      const rawStages = stagesRef ? this._getEntity(stagesRef, responses) : [];
      const stages = (Array.isArray(rawStages) ? rawStages : []).map(stageRef => {
        const stage = this._getEntity(stageRef.href, responses);
        if (!stage) return null;

        const stageNameRef = stage.name?.href;
        const stageName = stageNameRef ? this._getEntity(stageNameRef, responses) : `Stage ${stage.id}`;

        return {
          id: stage.id,
          name: stageName,
          type: stage.type
        };
      }).filter(Boolean);

      return {
        id: cat.id,
        name: cat.name,
        shortName: cat.shortName,
        gender: cat.gender,
        age: cat.age,
        stages
      };
    }).filter(Boolean);

    return {
      id: tEntity.id || tournamentId,
      name: tEntity.fullname,
      publicResultsUrl: tEntity.publicResultsUrl,
      teamCountPublished: tEntity.teamCountPublished,
      schedulePublished: tEntity.schedulePublished,
      arenas,
      categories
    };
  }
}
export default CupManagerAPI;
