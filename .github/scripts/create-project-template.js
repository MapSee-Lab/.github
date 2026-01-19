// Organization에 프로젝트 템플릿 생성 스크립트
// 사용: node .github/scripts/create-project-template.js

const { Octokit } = require("@octokit/rest");

const octokit = new Octokit({
  auth: process.env.GITHUB_TOKEN
});

const ORG_NAME = "MapSee-Lab";
const PROJECT_NAME = process.env.PROJECT_NAME || "프로젝트 진행 대시보드";

async function createProjectTemplate() {
  console.log(`Creating project: ${PROJECT_NAME} in ${ORG_NAME}`);

  try {
    // 1. Organization ID 가져오기
    const orgQuery = `
      query($login: String!) {
        organization(login: $login) {
          id
        }
      }
    `;

    const orgData = await octokit.graphql(orgQuery, { login: ORG_NAME });
    const orgId = orgData.organization.id;

    console.log(`Organization ID: ${orgId}`);

    // 2. 프로젝트 생성
    const createProjectMutation = `
      mutation($orgId: ID!, $title: String!) {
        createProjectV2(input: {ownerId: $orgId, title: $title}) {
          projectV2 {
            id
            number
            url
          }
        }
      }
    `;

    const projectData = await octokit.graphql(createProjectMutation, {
      orgId,
      title: PROJECT_NAME
    });

    const projectId = projectData.createProjectV2.projectV2.id;
    const projectNumber = projectData.createProjectV2.projectV2.number;
    const projectUrl = projectData.createProjectV2.projectV2.url;

    console.log(`✅ Project created: #${projectNumber}`);
    console.log(`   URL: ${projectUrl}`);

    // 3. Status 필드 ID 가져오기
    const fieldsQuery = `
      query($orgName: String!, $number: Int!) {
        organization(login: $orgName) {
          projectV2(number: $number) {
            id
            fields(first: 20) {
              nodes {
                ... on ProjectV2SingleSelectField {
                  id
                  name
                  options {
                    id
                    name
                  }
                }
              }
            }
          }
        }
      }
    `;

    // 프로젝트가 생성된 직후라서 약간 대기
    await new Promise(resolve => setTimeout(resolve, 2000));

    const fieldsData = await octokit.graphql(fieldsQuery, {
      orgName: ORG_NAME,
      number: projectNumber
    });

    const statusField = fieldsData.organization.projectV2.fields.nodes.find(
      f => f.name === 'Status'
    );

    if (!statusField) {
      console.log('⚠️ Status field not found. You may need to create it manually in the UI.');
      console.log(`   Project URL: ${projectUrl}`);
      return;
    }

    console.log(`Status field found: ${statusField.id}`);

    // 4. Status 필드 옵션 업데이트
    const updateFieldMutation = `
      mutation($projectId: ID!, $fieldId: ID!, $options: [ProjectV2SingleSelectFieldOptionInput!]!) {
        updateProjectV2Field(
          input: {
            projectId: $projectId
            fieldId: $fieldId
            singleSelectOptions: $options
          }
        ) {
          projectV2Field {
            ... on ProjectV2SingleSelectField {
              id
              options {
                id
                name
              }
            }
          }
        }
      }
    `;

    const statusOptions = [
      { name: '작업 전', color: 'BLUE', description: '작업 시작 전 준비 상태' },
      { name: '작업 중', color: 'GREEN', description: '작업이 진행 중인 상태' },
      { name: '확인 대기', color: 'YELLOW', description: '담당자 확인 필요' },
      { name: '피드백', color: 'PURPLE', description: '수정 필요' },
      { name: '작업 완료', color: 'GRAY', description: '작업 완료' },
      { name: '취소', color: 'RED', description: '작업 취소됨' }
    ];

    await octokit.graphql(updateFieldMutation, {
      projectId,
      fieldId: statusField.id,
      options: statusOptions
    });

    console.log('✅ Status field options updated:');
    statusOptions.forEach(opt => console.log(`   - ${opt.name}`));

    // 5. 완료 메시지
    console.log('\n🎉 Project template created successfully!');
    console.log(`   Project Number: ${projectNumber}`);
    console.log(`   Project URL: ${projectUrl}`);
    console.log('\n📝 Next steps:');
    console.log('   1. Update workflow files with PROJECT_NUMBER and PROJECT_URL');
    console.log('   2. Create views (Backlog, Board, etc.) in the UI');
    console.log('   3. Configure automation workflows');

  } catch (error) {
    console.error('❌ Error creating project:', error.message);
    if (error.errors) {
      error.errors.forEach(err => console.error(`   - ${err.message}`));
    }
    process.exit(1);
  }
}

createProjectTemplate();
