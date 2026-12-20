/* ALSO Projects — shared Supabase browser client.
 * The publishable key is intentionally public; never place a service-role/secret key here.
 */
(function (global) {
  'use strict';

  if (!global.supabase || typeof global.supabase.createClient !== 'function') {
    console.error('Supabase JavaScript SDK failed to load.');
    global.alsoBackendReady = false;
    return;
  }

  var client = global.supabase.createClient(
    'https://cvddqabxukdrstmddpte.supabase.co',
    'sb_publishable_4a--vFrf1DnoLFP4svaR-w_YF8RJShl',
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      },
      realtime: {
        params: { eventsPerSecond: 10 }
      }
    }
  );

  global.alsoSupabase = client;
  global.alsoBackendReady = true;

  function fail(error, fallback) {
    if (error) throw new Error(error.message || fallback || 'Supabase request failed.');
  }

  async function requireUser() {
    if (!global.alsoBackendReady) throw new Error('The secure sign-in service could not be loaded. Refresh the page and try again.');
    var result = await client.auth.getUser();
    if (result.error || !result.data.user) {
      var next = global.location.pathname + global.location.search + global.location.hash;
      global.location.replace('index.html?next=' + encodeURIComponent(next));
      return null;
    }
    return result.data.user;
  }

  async function ensureWorkspace(user) {
    var orgResult = await client.from('organisations')
      .select('id,name,slug,created_at')
      .order('created_at', { ascending: true })
      .limit(1);
    fail(orgResult.error, 'Could not load your organisation.');

    var organisation = orgResult.data && orgResult.data[0];
    if (!organisation) {
      var slug = 'also-workspace-' + user.id.replace(/-/g, '').slice(0, 12);
      var createdOrg = await client.from('organisations')
        .insert({ name: 'ALSO Workspace', slug: slug, created_by: user.id })
        .select('id,name,slug,created_at')
        .single();
      fail(createdOrg.error, 'Could not create your ALSO organisation.');
      organisation = createdOrg.data;
    }

    var projectResult = await client.from('projects')
      .select('id,organisation_id,name,description,industry_template,location,status,progress,created_at')
      .eq('organisation_id', organisation.id)
      .order('created_at', { ascending: true })
      .limit(1);
    fail(projectResult.error, 'Could not load your projects.');

    var firstProject = projectResult.data && projectResult.data[0];
    if (!firstProject) {
      var createdProject = await client.from('projects')
        .insert({
          organisation_id: organisation.id,
          name: 'General Project',
          description: 'Shared workspace for project communication and coordination.',
          industry_template: 'Custom Project',
          status: 'New',
          created_by: user.id
        })
        .select('id,organisation_id,name,description,industry_template,location,status,progress,created_at')
        .single();
      fail(createdProject.error, 'Could not create your first project.');
      firstProject = createdProject.data;
    }

    return { organisation: organisation, firstProject: firstProject };
  }

  async function listProjects(organisationId) {
    var result = await client.from('projects')
      .select('id,organisation_id,name,description,industry_template,location,status,progress,created_at')
      .eq('organisation_id', organisationId)
      .order('created_at', { ascending: false });
    fail(result.error, 'Could not load projects.');
    return result.data || [];
  }

  async function createProject(organisationId, userId, project) {
    var result = await client.from('projects')
      .insert({
        organisation_id: organisationId,
        created_by: userId,
        name: project.name,
        description: project.description || '',
        industry_template: project.template || 'Custom Project',
        location: project.location || '',
        status: 'New',
        progress: 0
      })
      .select('id,organisation_id,name,description,industry_template,location,status,progress,created_at')
      .single();
    fail(result.error, 'Could not create the project.');
    return result.data;
  }

  async function getProject(projectId) {
    var result = await client.from('projects')
      .select('id,organisation_id,name,description,industry_template,location,status,progress,created_at')
      .eq('id', projectId)
      .single();
    fail(result.error, 'Could not load this project or you do not have access.');
    return result.data;
  }

  async function listProjectMembers(projectId) {
    var memberships = await client.from('project_members')
      .select('user_id,role')
      .eq('project_id', projectId);
    fail(memberships.error, 'Could not load project members.');
    var ids = (memberships.data || []).map(function (item) { return item.user_id; });
    if (!ids.length) return [];

    var profiles = await client.from('profiles')
      .select('id,display_name')
      .in('id', ids);
    fail(profiles.error, 'Could not load member profiles.');

    var byId = {};
    (profiles.data || []).forEach(function (profile) { byId[profile.id] = profile; });
    return (memberships.data || []).map(function (member) {
      var profile = byId[member.user_id] || {};
      return {
        user_id: member.user_id,
        role: member.role,
        display_name: profile.display_name || 'Project member'
      };
    });
  }

  async function listMessages(projectId, channelName) {
    var result = await client.from('messages')
      .select('id,project_id,sender_id,body,channel,created_at')
      .eq('project_id', projectId)
      .eq('channel', channelName)
      .is('deleted_at', null)
      .order('created_at', { ascending: true })
      .limit(100);
    fail(result.error, 'Could not load project messages.');

    var rows = result.data || [];
    var ids = Array.from(new Set(rows.map(function (row) { return row.sender_id; })));
    var profiles = ids.length
      ? await client.from('profiles').select('id,display_name').in('id', ids)
      : { data: [], error: null };
    fail(profiles.error, 'Could not load message authors.');

    var names = {};
    (profiles.data || []).forEach(function (profile) { names[profile.id] = profile.display_name || 'Project member'; });
    return rows.map(function (row) {
      row.sender_name = names[row.sender_id] || 'Project member';
      return row;
    });
  }

  async function sendMessage(projectId, senderId, channelName, body) {
    var result = await client.from('messages')
      .insert({
        project_id: projectId,
        sender_id: senderId,
        channel: channelName,
        body: body
      })
      .select('id,project_id,sender_id,body,channel,created_at')
      .single();
    fail(result.error, 'Could not send your message.');
    return result.data;
  }

  function subscribeToMessages(projectId, callback) {
    return client.channel('also-project-chat-' + projectId)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: 'project_id=eq.' + projectId
      }, function (payload) {
        callback(payload.new);
      })
      .subscribe();
  }

  async function createMentions(messageId, mentionedUserIds) {
    var uniqueIds = Array.from(new Set(mentionedUserIds || []));
    if (!uniqueIds.length) return;
    var result = await client.from('message_mentions').insert(
      uniqueIds.map(function (userId) {
        return { message_id: messageId, mentioned_user_id: userId };
      })
    );
    fail(result.error, 'The message was sent, but one or more mentions could not be saved.');
  }

  global.alsoData = {
    requireUser: requireUser,
    ensureWorkspace: ensureWorkspace,
    listProjects: listProjects,
    createProject: createProject,
    getProject: getProject,
    listProjectMembers: listProjectMembers,
    listMessages: listMessages,
    sendMessage: sendMessage,
    subscribeToMessages: subscribeToMessages,
    createMentions: createMentions
  };
})(window);
